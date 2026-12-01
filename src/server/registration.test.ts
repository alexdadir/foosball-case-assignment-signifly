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

  it("refuses a deadline that has already passed", async () => {
    const { service } = setup();
    await expectCode(
      service.createTournament(signUpCup({ registration: { closesAt: "2026-11-30T09:00:00Z", maxTeams: 4 } })),
      "validation",
    );
  });

  it("needs two teams up front only without sign-ups", () => {
    expect(CreateTournamentSchema.safeParse(signUpCup()).success).toBe(true);
    expect(CreateTournamentSchema.safeParse(signUpCup({ registration: null })).success).toBe(false);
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

  it("stops at the number of spots, for everyone", async () => {
    const { service } = setup();
    const { tournament } = await service.createTournament(signUpCup({ registration: { closesAt: null, maxTeams: 2 } }));
    await service.registerTeam(tournament.slug, alex, ctx);
    await service.registerTeam(tournament.slug, freja, ctx);
    await expectCode(service.registerTeam(tournament.slug, ida, ctx), "locked");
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
    expect(updated.tournament.registration).toEqual({ closesAt: null, maxTeams: 2 });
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
    await expectCode(service.registerTeam(slug, { ...alex, members: ["Mads Kjær"] }, ctx), "locked");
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

  it("can go back to sign-ups until the first score, then the teams are locked", async () => {
    const { service, slug, snapshot } = await withTeams(3);
    const started = await service.changeStatus(slug, { status: "active", expectedVersion: snapshot.tournament.version }, ctx);
    const reopened = await service.changeStatus(
      slug,
      { status: "registration", expectedVersion: started.tournament.version },
      ctx,
    );
    expect(reopened.tournament.status).toBe("registration");
    expect(reopened.matches).toEqual([]);
    expect(reopened.teams).toHaveLength(3);

    const again = await service.changeStatus(slug, { status: "active", expectedVersion: reopened.tournament.version }, ctx);
    const match = again.matches[0];
    const scored = await service.recordResult(
      slug,
      match.id,
      { homeScore: 10, awayScore: 4, expectedVersion: match.version, actor: "Alex" },
      ctx,
    );
    await expectCode(
      service.changeStatus(slug, { status: "registration", expectedVersion: scored.tournament.version }, ctx),
      "locked",
    );
  });

  it("can open sign-ups on a tournament created with its teams, before any score", async () => {
    const { service } = setup();
    const created = await service.createTournament(signUpCup({ teams: [alex, freja], registration: null }));
    expect(created.tournament.status).toBe("active");
    const opened = await service.changeStatus(
      created.tournament.slug,
      { status: "registration", expectedVersion: created.tournament.version },
      ctx,
    );
    expect(opened.tournament.registration).toEqual({ closesAt: null, maxTeams: 8 });
    await service.registerTeam(created.tournament.slug, ida, ctx);
  });

  it("keeps scores out until the fixtures are drawn", async () => {
    const { service, slug } = await withTeams(2);
    await expectCode(service.renameTeam(slug, "any", { name: "X", actor: "Alex" }, ctx), "locked");
  });
});
