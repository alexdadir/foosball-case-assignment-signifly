import { describe, expect, it } from "vitest";
import { ClearResultSchema, CreateTournamentSchema, RecordResultSchema, type TournamentChangedEvent } from "@/contracts";
import { AppError } from "./errors";
import { MemoryTournamentRepository } from "./repositories/memory-repository";
import { createTournamentService } from "./tournament-service";

const ctx = { device: "iPhone · Safari" };

async function setup() {
  const events: TournamentChangedEvent[] = [];
  const service = createTournamentService({
    repo: new MemoryTournamentRepository(),
    publisher: { publish: async (e) => void events.push(e) },
  });
  const snapshot = await service.createTournament({
    name: "Friday Bar Showdown",
    pin: "4321",
    format: { targetScore: 10, legs: 1 },
    teams: [
      { name: "Team A", members: ["Ann", "Bo"], color: "green" },
      { name: "Team B", members: ["Cy"], color: "pink" },
      { name: "Team C", members: ["Di", "Ed"], color: "sky" },
    ],
  });
  return { service, snapshot, events, slug: snapshot.tournament.slug };
}

async function expectCode(promise: Promise<unknown>, code: AppError["code"]) {
  await expect(promise).rejects.toSatisfy((e) => e instanceof AppError && e.code === code);
}

describe("tournament service", () => {
  it("creates a tournament with fixtures, monograms and a hashed PIN", async () => {
    const { service, snapshot, slug } = await setup();
    expect(slug).toBe("friday-bar-showdown");
    expect(snapshot.matches).toHaveLength(3);
    expect(snapshot.teams.map((t) => t.shortName)).toEqual(["TA", "TB", "TC"]);
    expect(await service.checkPin(slug, "4321")).toBe(true);
    expect(await service.checkPin(slug, "0000")).toBe(false);
  });

  it("records a result, audits it and notifies every screen", async () => {
    const { service, snapshot, events, slug } = await setup();
    const match = snapshot.matches[0];
    const updated = await service.recordResult(
      slug,
      match.id,
      { homeScore: 10, awayScore: 6, expectedVersion: match.version, actor: "Alex" },
      ctx,
    );
    expect(updated.matches[0].result).toMatchObject({ homeScore: 10, awayScore: 6 });
    expect(events).toEqual([{ slug, version: updated.tournament.version }]);
    const [entry] = await service.history(slug);
    expect(entry).toMatchObject({ type: "recorded", actor: "Alex", device: "iPhone · Safari", before: null });
  });

  it("rejects impossible foosball scores", async () => {
    const { service, snapshot, slug } = await setup();
    const match = snapshot.matches[0];
    await expectCode(
      service.recordResult(slug, match.id, { homeScore: 10, awayScore: 10, expectedVersion: 1, actor: "Alex" }, ctx),
      "validation",
    );
    await expectCode(
      service.recordResult(slug, match.id, { homeScore: 7, awayScore: 3, expectedVersion: 1, actor: "Alex" }, ctx),
      "validation",
    );
  });

  it("refuses a stale edit instead of silently overwriting (two scorekeepers at once)", async () => {
    const { service, snapshot, slug } = await setup();
    const match = snapshot.matches[0];
    await service.recordResult(slug, match.id, { homeScore: 10, awayScore: 2, expectedVersion: 1, actor: "Alex" }, ctx);
    await expectCode(
      service.recordResult(
        slug,
        match.id,
        { homeScore: 3, awayScore: 10, expectedVersion: 1, actor: "Bo", reason: "Wrong winner" },
        ctx,
      ),
      "conflict",
    );
  });

  it("marks corrections and keeps the original play time", async () => {
    const { service, snapshot, slug } = await setup();
    const match = snapshot.matches[0];
    const first = await service.recordResult(
      slug,
      match.id,
      { homeScore: 10, awayScore: 2, expectedVersion: 1, actor: "Alex" },
      ctx,
    );
    const corrected = await service.recordResult(
      slug,
      match.id,
      { homeScore: 2, awayScore: 10, expectedVersion: 2, reason: "Swapped", actor: "Bo" },
      ctx,
    );
    expect(corrected.matches[0].editCount).toBe(1);
    expect(corrected.matches[0].result!.playedAt).toBe(first.matches[0].result!.playedAt);
    const [latest] = await service.history(slug);
    expect(latest).toMatchObject({ type: "corrected", reason: "Swapped", actor: "Bo", before: { homeScore: 10 } });
  });

  it("locks results once the tournament is finished", async () => {
    const { service, snapshot, slug } = await setup();
    await service.changeStatus(slug, { status: "finished", expectedVersion: 1 }, ctx);
    await expectCode(
      service.recordResult(
        slug,
        snapshot.matches[0].id,
        { homeScore: 10, awayScore: 1, expectedVersion: 1, actor: "Alex" },
        ctx,
      ),
      "locked",
    );
  });

  it("won't change a score without a reason", async () => {
    const { service, snapshot, slug } = await setup();
    const match = snapshot.matches[0];
    await service.recordResult(slug, match.id, { homeScore: 10, awayScore: 2, expectedVersion: 1, actor: "Alex" }, ctx);
    await expectCode(
      service.recordResult(slug, match.id, { homeScore: 2, awayScore: 10, expectedVersion: 2, actor: "Bo" }, ctx),
      "validation",
    );
  });
});

describe("team names", () => {
  it("names teams after their players unless they choose a name", async () => {
    const service = createTournamentService({
      repo: new MemoryTournamentRepository(),
      publisher: { publish: async () => {} },
    });
    const snapshot = await service.createTournament({
      name: "Names",
      pin: "4321",
      format: { targetScore: 10, legs: 1 },
      teams: [
        { name: "", members: ["Alex Dadi", "Signe Mølgaard"], color: "green" },
        { name: "Rod Rockets", members: ["Ann"], color: "pink" },
      ],
    });
    expect(snapshot.teams.map((t) => [t.name, t.shortName])).toEqual([
      ["Alex & Signe", "AS"],
      ["Rod Rockets", "RR"],
    ]);
  });

  it("lets a team pick a name, signed and logged, and go back to its players' names", async () => {
    const { service, snapshot, events, slug } = await setup();
    const team = snapshot.teams[0];

    const renamed = await service.renameTeam(slug, team.id, { name: "Pixel Pushers", actor: "Ann" }, ctx);
    expect(renamed.teams[0]).toMatchObject({ name: "Pixel Pushers", shortName: "PP" });
    expect(events).toHaveLength(1);
    expect((await service.history(slug))[0]).toMatchObject({
      type: "renamed",
      actor: "Ann",
      reason: "Team A → Pixel Pushers",
    });

    const reset = await service.renameTeam(slug, team.id, { name: "", actor: "Ann" }, ctx);
    expect(reset.teams[0]).toMatchObject({ name: "Ann & Bo", shortName: "AB" });
  });

  it("won't give two teams the same name", async () => {
    const { service, snapshot, slug } = await setup();
    await expectCode(
      service.renameTeam(slug, snapshot.teams[0].id, { name: "team b", actor: "Ann" }, ctx),
      "validation",
    );
  });
});

describe("score change contract", () => {
  it("never accepts an anonymous change, and removing a result needs a reason", () => {
    expect(RecordResultSchema.safeParse({ homeScore: 10, awayScore: 2, expectedVersion: 1 }).success).toBe(false);
    expect(RecordResultSchema.safeParse({ homeScore: 10, awayScore: 2, expectedVersion: 1, actor: "  " }).success).toBe(
      false,
    );
    expect(ClearResultSchema.safeParse({ expectedVersion: 2, actor: "Alex" }).success).toBe(false);
    expect(ClearResultSchema.safeParse({ expectedVersion: 2, actor: "Alex", reason: "Wrong match" }).success).toBe(true);
  });

  it("allows tournament names up to 60 characters and distinguishes same-team duplicate players", () => {
    const longName = "Signifly Annual Autumn Table Foosball Championship 2026";
    expect(longName.length).toBeGreaterThan(40);
    expect(longName.length).toBeLessThanOrEqual(60);

    const valid = CreateTournamentSchema.safeParse({
      name: longName,
      pin: "1234",
      format: { targetScore: 10, legs: 1 },
      teams: [
        { name: "", members: ["Ann", "Bo"], color: "green" },
        { name: "", members: ["Cy", "Di"], color: "pink" },
      ],
    });
    expect(valid.success).toBe(true);

    const dupSameTeam = CreateTournamentSchema.safeParse({
      name: "Cup",
      pin: "1234",
      format: { targetScore: 10, legs: 1 },
      teams: [
        { name: "", members: ["Alex", "alex"], color: "green" },
        { name: "", members: ["Cy"], color: "pink" },
      ],
    });
    expect(dupSameTeam.success).toBe(false);
    expect(dupSameTeam.error?.issues[0]?.message).toBe("Player names on a team must be different");
  });
});
