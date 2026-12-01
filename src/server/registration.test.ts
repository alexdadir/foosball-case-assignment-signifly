import { describe, expect, it } from "vitest";
import { CreateTournamentSchema, type CreateTournamentInput, type TournamentChangedEvent } from "@/contracts";
import { AppError } from "./errors";
import { MemoryTournamentRepository } from "./repositories/memory-repository";
import type { TournamentRepository } from "./repositories/tournament-repository";
import { createTournamentService } from "./tournament-service";

const ctx = { device: "iPhone · Safari" };
const start = new Date("2026-12-01T09:00:00Z");

function setup(repo: TournamentRepository = new MemoryTournamentRepository()) {
  const clock = { now: start };
  const events: TournamentChangedEvent[] = [];
  const service = createTournamentService({
    repo,
    publisher: { publish: async (e) => void events.push(e) },
    now: () => clock.now,
  });
  return { service, events, clock };
}

const signUpCup = (overrides: Partial<CreateTournamentInput> = {}): CreateTournamentInput => ({
  name: "Winter Cup",
  pin: "4321",
  format: { targetScore: 10, legs: 1 },
  teams: [],
  registration: { closesAt: "2026-12-04T11:00:00Z", maxTeams: 4 },
  ...overrides,
});

const alex = { name: "", members: ["Alex Dadi", "Signe Mølgaard"], color: "green" as const };
const freja = { name: "Pixel Pushers", members: ["Freja Holm"], color: "pink" as const };
const ida = { name: "", members: ["Ida Lund", "Oscar Berg"], color: "sky" as const };

async function expectCode(promise: Promise<unknown>, code: AppError["code"]) {
  await expect(promise).rejects.toSatisfy((e) => e instanceof AppError && e.code === code);
}

describe("creating a tournament with sign-ups", () => {
  it("opens sign-ups with no teams and no fixtures yet", async () => {
    const { service } = setup();
    const snapshot = await service.createTournament(signUpCup());
    expect(snapshot.tournament).toMatchObject({
      status: "registration",
      registration: { closesAt: "2026-12-04T11:00:00.000Z", maxTeams: 4 },
    });
    expect(snapshot.teams).toEqual([]);
    expect(snapshot.matches).toEqual([]);
  });

  it("keeps teams the scorekeeper already knows", async () => {
    const { service } = setup();
    const snapshot = await service.createTournament(signUpCup({ teams: [alex] }));
    expect(snapshot.teams.map((t) => t.name)).toEqual(["Alex & Signe"]);
    expect(snapshot.matches).toEqual([]);
  });

  it("can start playing right away and keep sign-ups open", async () => {
    const { service } = setup();
    const snapshot = await service.createTournament(signUpCup({ teams: [alex, freja], startNow: true }));
    expect(snapshot.tournament.status).toBe("active");
    expect(snapshot.matches).toHaveLength(1);
    const { snapshot: joined } = await service.registerTeam(snapshot.tournament.slug, ida, ctx);
    expect(joined.matches).toHaveLength(3);
  });

  it("refuses a deadline that has already passed", async () => {
    const { service } = setup();
    await expectCode(
      service.createTournament(signUpCup({ registration: { closesAt: "2026-11-30T09:00:00Z", maxTeams: 4 } })),
      "validation",
    );
  });

  it("needs two teams up front only when play starts right away", () => {
    expect(CreateTournamentSchema.safeParse(signUpCup()).success).toBe(true);
    expect(CreateTournamentSchema.safeParse(signUpCup({ registration: null })).success).toBe(false);
    expect(CreateTournamentSchema.safeParse(signUpCup({ startNow: true })).success).toBe(false);
    expect(CreateTournamentSchema.safeParse(signUpCup({ startNow: true, teams: [alex, freja] })).success).toBe(true);
    expect(
      CreateTournamentSchema.safeParse(
        signUpCup({ teams: [alex, freja, ida], registration: { closesAt: null, maxTeams: 2 } }),
      ).success,
    ).toBe(false);
  });
});

describe("signing up", () => {
  it("adds the team, logs it under the player's name and tells every screen", async () => {
    const { service, events } = setup();
    const { tournament } = await service.createTournament(signUpCup());
    const { snapshot, team } = await service.registerTeam(tournament.slug, alex, ctx);

    expect(team).toMatchObject({ name: "Alex & Signe", shortName: "AS", color: "green", seed: 1 });
    expect(snapshot.teams).toHaveLength(1);
    expect(events).toEqual([{ slug: tournament.slug, version: snapshot.tournament.version }]);
    expect((await service.history(tournament.slug))[0]).toMatchObject({
      type: "registered",
      reason: "Alex & Signe",
      actor: "Alex Dadi",
      device: "iPhone · Safari",
    });
  });

  it("won't put a player on two teams, and says where they already are", async () => {
    const { service } = setup();
    const { tournament } = await service.createTournament(signUpCup());
    await service.registerTeam(tournament.slug, alex, ctx);
    const attempt = service.registerTeam(tournament.slug, { ...ida, members: ["signe mølgaard", "Ida Lund"] }, ctx);
    await expect(attempt).rejects.toMatchObject({
      code: "validation",
      message: "Signe Mølgaard is already in, on Alex & Signe.",
      details: { field: "members.0" },
    });
  });

  it("gives a clashing colour away quietly instead of failing", async () => {
    const { service } = setup();
    const { tournament } = await service.createTournament(signUpCup());
    await service.registerTeam(tournament.slug, alex, ctx);
    const { team } = await service.registerTeam(tournament.slug, { ...ida, color: "green" }, ctx);
    expect(team.color).not.toBe("green");
  });

  it("closes at the deadline for players, but the scorekeeper can still add a late team", async () => {
    const { service, clock } = setup();
    const { tournament } = await service.createTournament(signUpCup());
    clock.now = new Date("2026-12-04T11:00:00Z");
    await expectCode(service.registerTeam(tournament.slug, alex, ctx), "locked");
    const { team } = await service.registerTeam(tournament.slug, alex, ctx, { byScorekeeper: true });
    expect((await service.history(tournament.slug))[0]).toMatchObject({ type: "registered", actor: "Scorekeeper" });
    expect(team.name).toBe("Alex & Signe");
  });

  it("stops players at the number of spots; the scorekeeper's team adds a spot", async () => {
    const { service } = setup();
    const { tournament } = await service.createTournament(signUpCup({ registration: { closesAt: null, maxTeams: 2 } }));
    await service.registerTeam(tournament.slug, alex, ctx);
    await service.registerTeam(tournament.slug, freja, ctx);
    await expectCode(service.registerTeam(tournament.slug, ida, ctx), "locked");
    const { snapshot } = await service.registerTeam(tournament.slug, ida, ctx, { byScorekeeper: true });
    expect(snapshot.tournament.registration?.maxTeams).toBe(3);
  });

  it("never goes past eight teams, even for the scorekeeper", async () => {
    const { service } = setup();
    const { tournament } = await service.createTournament(signUpCup({ registration: { closesAt: null, maxTeams: 8 } }));
    for (let i = 0; i < 8; i++) {
      await service.registerTeam(tournament.slug, { name: "", members: [`Player ${i}`], color: "green" }, ctx);
    }
    await expectCode(service.registerTeam(tournament.slug, ida, ctx, { byScorekeeper: true }), "validation");
  });

  it("re-checks and retries when someone else signs up at the same moment", async () => {
    const memory = new MemoryTournamentRepository();
    let collisions = 1;
    // A repository where the first write loses a race to another sign-up.
    const racing: TournamentRepository = Object.assign(Object.create(memory), {
      addTeam: async (change: Parameters<TournamentRepository["addTeam"]>[0]) => {
        if (collisions-- > 0) {
          await memory.addTeam({
            ...change,
            team: { ...change.team, id: "other", name: "Ida & Oscar", shortName: "IO", members: ["Ida Lund"] },
          });
        }
        return memory.addTeam(change);
      },
    });
    const { service } = setup(racing);
    const { tournament } = await service.createTournament(signUpCup());
    const { snapshot } = await service.registerTeam(tournament.slug, alex, ctx);
    expect(snapshot.teams.map((t) => t.name)).toEqual(["Ida & Oscar", "Alex & Signe"]);
  });
});

describe("changing and withdrawing an entry", () => {
  it("adds a teammate later, logged as a change", async () => {
    const { service } = setup();
    const { tournament } = await service.createTournament(signUpCup());
    const { team } = await service.registerTeam(tournament.slug, { ...alex, members: ["Alex Dadi"] }, ctx);
    const updated = await service.updateTeamEntry(tournament.slug, team.id, alex, ctx, { actor: null });
    expect(updated.teams[0]).toMatchObject({ name: "Alex & Signe", members: ["Alex Dadi", "Signe Mølgaard"] });
    expect((await service.history(tournament.slug))[0]).toMatchObject({
      type: "updated",
      reason: "Alex → Alex & Signe",
      actor: "Alex Dadi",
    });
  });

  it("frees the spot when a team withdraws", async () => {
    const { service } = setup();
    const { tournament } = await service.createTournament(signUpCup({ registration: { closesAt: null, maxTeams: 2 } }));
    const { team } = await service.registerTeam(tournament.slug, alex, ctx);
    await service.registerTeam(tournament.slug, freja, ctx);
    const after = await service.withdrawTeam(tournament.slug, team.id, ctx, { actor: "Scorekeeper" });
    expect(after.teams.map((t) => t.name)).toEqual(["Pixel Pushers"]);
    await service.registerTeam(tournament.slug, ida, ctx);
  });

  it("won't shrink the spots below the teams already in", async () => {
    const { service } = setup();
    const { tournament } = await service.createTournament(signUpCup());
    await service.registerTeam(tournament.slug, alex, ctx);
    await service.registerTeam(tournament.slug, freja, ctx);
    await expectCode(service.updateSignUps(tournament.slug, { closesAt: null, maxTeams: 1 }), "validation");
    const updated = await service.updateSignUps(tournament.slug, { closesAt: null, maxTeams: 2 });
    expect(updated.tournament.registration).toEqual({ closesAt: null, maxTeams: 2, entry: "teams" });
  });
});

describe("starting the tournament", () => {
  async function withTeams(count: number) {
    const harness = setup();
    const { tournament } = await harness.service.createTournament(signUpCup());
    let snapshot = (await harness.service.getSnapshot(tournament.slug))!;
    for (const entry of [alex, freja, ida].slice(0, count)) {
      snapshot = (await harness.service.registerTeam(tournament.slug, entry, ctx)).snapshot;
    }
    return { ...harness, slug: tournament.slug, snapshot };
  }

  it("draws the fixtures from the teams that signed up, in sign-up order", async () => {
    const { service, slug, snapshot } = await withTeams(3);
    const started = await service.changeStatus(
      slug,
      { status: "active", expectedVersion: snapshot.tournament.version, actor: "Liv" },
      ctx,
    );
    expect(started.tournament.status).toBe("active");
    expect(started.matches).toHaveLength(3);
    expect((await service.history(slug))[0]).toMatchObject({ type: "started", actor: "Liv" });
  });

  it("needs two teams", async () => {
    const { service, slug, snapshot } = await withTeams(1);
    await expectCode(
      service.changeStatus(slug, { status: "active", expectedVersion: snapshot.tournament.version }, ctx),
      "validation",
    );
  });

  it("won't start on a team list the scorekeeper hasn't seen", async () => {
    const { service, slug, snapshot } = await withTeams(2);
    await service.registerTeam(slug, ida, ctx);
    await expectCode(
      service.changeStatus(slug, { status: "active", expectedVersion: snapshot.tournament.version }, ctx),
      "conflict",
    );
  });

  it("doesn't go back to sign-ups once started: teams join while it's played instead", async () => {
    const { service, slug, snapshot } = await withTeams(2);
    const started = await service.changeStatus(slug, { status: "active", expectedVersion: snapshot.tournament.version }, ctx);
    await expectCode(
      service.changeStatus(slug, { status: "registration", expectedVersion: started.tournament.version }, ctx),
      "validation",
    );
  });

  it("keeps scores out until the fixtures are drawn", async () => {
    const { service, slug } = await withTeams(2);
    await expectCode(service.renameTeam(slug, "any", { name: "X", actor: "Alex" }, ctx), "locked");
  });
});

describe("joining while the tournament is played", () => {
  async function underway() {
    const harness = setup();
    const { tournament } = await harness.service.createTournament(signUpCup({ teams: [alex, freja, ida], startNow: true }));
    const [first] = tournament.status === "active" ? (await harness.service.getSnapshot(tournament.slug)).matches : [];
    const scored = await harness.service.recordResult(
      tournament.slug,
      first.id,
      { homeScore: 10, awayScore: 6, expectedVersion: first.version, actor: "Alex Dadi" },
      ctx,
    );
    return { ...harness, slug: tournament.slug, scored };
  }

  const mads = { name: "", members: ["Mads Kjær"], color: "coral" as const };

  it("lets a team join after the first score, and adds its matches without touching any result", async () => {
    const { service, slug, scored } = await underway();
    const { snapshot, team } = await service.registerTeam(slug, mads, ctx);

    expect(snapshot.teams).toHaveLength(4);
    expect(snapshot.matches).toHaveLength(6);
    expect(snapshot.matches.filter((m) => m.homeTeamId === team.id || m.awayTeamId === team.id)).toHaveLength(3);
    const played = scored.matches.find((m) => m.result)!;
    expect(snapshot.matches.find((m) => m.id === played.id)).toEqual(played);
    expect(snapshot.matches.map((m) => m.order).sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6]);
    expect((await service.history(slug))[0]).toMatchObject({ type: "registered", reason: "Mads", actor: "Mads Kjær" });
  });

  it("follows the same sign-up rules: closed sign-ups stop players, not the scorekeeper", async () => {
    const { service, slug, scored } = await underway();
    await service.updateSignUps(slug, { closesAt: start.toISOString(), maxTeams: 8 });
    await expectCode(service.registerTeam(slug, mads, ctx), "locked");
    const { snapshot } = await service.registerTeam(slug, mads, ctx, { byScorekeeper: true });
    expect(snapshot.matches).toHaveLength(scored.matches.length + 3);
  });

  it("is only for the scorekeeper when the tournament was created without sign-ups, until they open them", async () => {
    const { service } = setup();
    const created = await service.createTournament(signUpCup({ teams: [alex, freja], registration: null }));
    const slug = created.tournament.slug;
    await expectCode(service.registerTeam(slug, ida, ctx), "locked");
    await service.registerTeam(slug, ida, ctx, { byScorekeeper: true });
    await service.updateSignUps(slug, { closesAt: null, maxTeams: 8 });
    const { snapshot } = await service.registerTeam(slug, mads, ctx);
    expect(snapshot.matches).toHaveLength(6);
  });

  it("stops at the final score", async () => {
    const { service } = setup();
    const created = await service.createTournament(signUpCup({ teams: [alex, freja], startNow: true }));
    const [only] = created.matches;
    await service.recordResult(
      created.tournament.slug,
      only.id,
      { homeScore: 10, awayScore: 2, expectedVersion: only.version, actor: "Alex Dadi" },
      ctx,
    );
    await expectCode(service.registerTeam(created.tournament.slug, ida, ctx), "locked");
    await expectCode(service.registerTeam(created.tournament.slug, ida, ctx, { byScorekeeper: true }), "locked");
  });

  it("leaves changing or withdrawing a started team to the scorekeeper", async () => {
    const { service, slug } = await underway();
    const { team } = await service.registerTeam(slug, mads, ctx);
    await expectCode(service.withdrawTeam(slug, team.id, ctx, { actor: null }), "locked");
    await expectCode(service.updateTeamEntry(slug, team.id, { ...mads, name: "Late Show" }, ctx, { actor: null }), "locked");
  });
});
