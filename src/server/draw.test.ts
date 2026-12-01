import { describe, expect, it } from "vitest";
import { CreateTournamentSchema, type CreateTournamentInput, type TournamentChangedEvent } from "@/contracts";
import { AppError } from "./errors";
import { MemoryTournamentRepository } from "./repositories/memory-repository";
import { createTournamentService } from "./tournament-service";

const ctx = { device: "iPhone · Safari" };
const start = new Date("2026-12-01T09:00:00Z");

function setup() {
  const clock = { now: start };
  const events: TournamentChangedEvent[] = [];
  const repo = new MemoryTournamentRepository();
  const service = createTournamentService({
    repo,
    publisher: { publish: async (e) => void events.push(e) },
    now: () => clock.now,
  });
  return { service, events, clock, repo };
}

const shuffleCup = (overrides: Partial<CreateTournamentInput> = {}): CreateTournamentInput => ({
  name: "Lunch Shuffle",
  pin: "4321",
  format: { targetScore: 5, legs: 1 },
  teams: [],
  registration: { closesAt: "2026-12-04T11:00:00Z", maxTeams: 2, entry: "players" },
  ...overrides,
});

async function expectCode(promise: Promise<unknown>, code: AppError["code"]) {
  await expect(promise).rejects.toSatisfy((e) => e instanceof AppError && e.code === code);
}

async function created(overrides: Partial<CreateTournamentInput> = {}) {
  const env = setup();
  const snapshot = await env.service.createTournament(CreateTournamentSchema.parse(shuffleCup(overrides)));
  return { ...env, slug: snapshot.tournament.slug, snapshot };
}

describe("creating a random-teams tournament", () => {
  it("opens sign-ups for players, with the names the scorekeeper already knows", async () => {
    const { snapshot } = await created({ players: ["Alex Dadi", "Signe Mølgaard"] });
    expect(snapshot.tournament).toMatchObject({ status: "registration", registration: { entry: "players", maxTeams: 2 } });
    expect(snapshot.players.map((p) => [p.name, p.seed])).toEqual([
      ["Alex Dadi", 1],
      ["Signe Mølgaard", 2],
    ]);
    expect(snapshot.teams).toEqual([]);
  });

  it("can't start before the draw, list teams, or list more players than fit", () => {
    expect(CreateTournamentSchema.safeParse(shuffleCup({ startNow: true })).success).toBe(false);
    expect(
      CreateTournamentSchema.safeParse(shuffleCup({ teams: [{ name: "", members: ["Alex"], color: "green" }] })).success,
    ).toBe(false);
    expect(CreateTournamentSchema.safeParse(shuffleCup({ players: ["A", "B", "C", "D", "E"] })).success).toBe(false);
    expect(CreateTournamentSchema.safeParse(shuffleCup({ players: ["Alex", "alex"] })).success).toBe(false);
  });
});

describe("signing up for the draw", () => {
  it("adds the player, logs it under their name and tells every screen", async () => {
    const { service, slug, events } = await created();
    const { snapshot, players } = await service.registerPlayers(slug, ["Freja Holm"], ctx);
    expect(players).toHaveLength(1);
    expect(snapshot.players.map((p) => p.name)).toEqual(["Freja Holm"]);
    expect(events.at(-1)?.version).toBe(snapshot.tournament.version);
    const [event] = await service.history(slug);
    expect(event).toMatchObject({ type: "joined", reason: "Freja Holm", actor: "Freja Holm" });
  });

  it("won't put the same name on the list twice", async () => {
    const { service, slug } = await created({ players: ["Freja Holm"] });
    await expectCode(service.registerPlayers(slug, ["  freja   holm "], ctx), "validation");
  });

  it("stops players when every spot is taken; the scorekeeper's names add spots", async () => {
    const { service, slug } = await created({ players: ["A", "B", "C", "D"] });
    await expectCode(service.registerPlayers(slug, ["E"], ctx), "locked");
    const { snapshot } = await service.registerPlayers(slug, ["E", "F", "G"], ctx, { byScorekeeper: true });
    expect(snapshot.players).toHaveLength(7);
    expect(snapshot.tournament.registration?.maxTeams).toBe(4);
  });

  it("takes one name at a time from players", async () => {
    const { service, slug } = await created();
    await expectCode(service.registerPlayers(slug, ["A", "B"], ctx), "validation");
  });

  it("closes at the deadline for players, but not for the scorekeeper", async () => {
    const { service, slug, clock } = await created();
    clock.now = new Date("2026-12-04T11:00:00Z");
    await expectCode(service.registerPlayers(slug, ["Late Larry"], ctx), "locked");
    const { snapshot } = await service.registerPlayers(slug, ["Late Larry"], ctx, { byScorekeeper: true });
    expect(snapshot.players).toHaveLength(1);
  });

  it("frees the spot when a player leaves", async () => {
    const { service, slug, snapshot } = await created({ players: ["A", "B"] });
    const after = await service.withdrawPlayer(slug, snapshot.players[0].id, ctx, { actor: null });
    expect(after.players.map((p) => p.name)).toEqual(["B"]);
    expect((await service.history(slug))[0]).toMatchObject({ type: "left", reason: "A" });
  });

  it("keeps whole teams out of a random draw, and players out of a team sign-up", async () => {
    const { service, slug } = await created();
    await expectCode(service.registerTeam(slug, { name: "", members: ["Alex"], color: "green" }, ctx), "locked");
    const teams = await service.createTournament(
      shuffleCup({ name: "Team Cup", registration: { closesAt: null, maxTeams: 4, entry: "teams" } }),
    );
    await expectCode(service.registerPlayers(teams.tournament.slug, ["Alex"], ctx), "locked");
  });

  it("counts spots in players when the settings change", async () => {
    const { service, slug } = await created({ players: ["A", "B", "C"] });
    await expectCode(service.updateSignUps(slug, { closesAt: null, maxTeams: 1 }), "validation");
    const snapshot = await service.updateSignUps(slug, { closesAt: null, maxTeams: 3, entry: "teams" });
    // Who signs up is settled at creation.
    expect(snapshot.tournament.registration).toMatchObject({ maxTeams: 3, entry: "players" });
  });
});

describe("drawing the teams", () => {
  it("turns the drawn pairs into teams, draws the fixtures, clears the list and closes sign-ups", async () => {
    const { service, slug, snapshot } = await created({ players: ["Alex Dadi", "Signe Lund", "Freja Holm"] });
    const [alex, signe, freja] = snapshot.players.map((p) => p.id);
    const started = await service.drawTeams(
      slug,
      { teams: [[freja, alex], [signe]], expectedVersion: snapshot.tournament.version, actor: "Alex" },
      ctx,
    );
    expect(started.tournament).toMatchObject({ status: "active", registration: null });
    expect(started.players).toEqual([]);
    expect(started.teams.map((t) => [t.name, t.members, t.seed])).toEqual([
      ["Freja & Alex", ["Freja Holm", "Alex Dadi"], 1],
      ["Signe", ["Signe Lund"], 2],
    ]);
    expect(started.matches).toHaveLength(1);
    expect((await service.history(slug))[0]).toMatchObject({ type: "drawn", reason: "3 players → 2 teams", actor: "Alex" });
  });

  it("won't draw from a list the scorekeeper hasn't seen", async () => {
    const { service, slug, snapshot } = await created({ players: ["A", "B", "C"] });
    await service.registerPlayers(slug, ["D"], ctx);
    const ids = snapshot.players.map((p) => p.id);
    await expectCode(
      service.drawTeams(slug, { teams: [[ids[0], ids[1]], [ids[2]]], expectedVersion: snapshot.tournament.version }, ctx),
      "conflict",
    );
  });

  it("refuses a draw that leaves someone out or puts two players on their own", async () => {
    const { service, slug, snapshot } = await created({ players: ["A", "B", "C", "D"] });
    const [a, b, c, d] = snapshot.players.map((p) => p.id);
    const expectedVersion = snapshot.tournament.version;
    await expectCode(service.drawTeams(slug, { teams: [[a, b], [c]], expectedVersion }, ctx), "validation");
    await expectCode(service.drawTeams(slug, { teams: [[a, b], [c], [d]], expectedVersion }, ctx), "validation");
  });

  it("is the only way to start a random-teams tournament", async () => {
    const { service, slug, snapshot } = await created({ players: ["A", "B", "C", "D"] });
    await expectCode(
      service.changeStatus(slug, { status: "active", expectedVersion: snapshot.tournament.version }, ctx),
      "validation",
    );
  });

  it("can't draw twice", async () => {
    const { service, slug, snapshot } = await created({ players: ["A", "B", "C", "D"] });
    const [a, b, c, d] = snapshot.players.map((p) => p.id);
    const started = await service.drawTeams(
      slug,
      { teams: [[a, b], [c, d]], expectedVersion: snapshot.tournament.version },
      ctx,
    );
    await expectCode(
      service.drawTeams(slug, { teams: [[a, c], [b, d]], expectedVersion: started.tournament.version }, ctx),
      "locked",
    );
  });
});
