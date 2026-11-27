import { describe, expect, it } from "vitest";
import type { TournamentChangedEvent } from "@/contracts";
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
      service.recordResult(slug, match.id, { homeScore: 10, awayScore: 10, expectedVersion: 1 }, ctx),
      "validation",
    );
    await expectCode(
      service.recordResult(slug, match.id, { homeScore: 7, awayScore: 3, expectedVersion: 1 }, ctx),
      "validation",
    );
  });

  it("refuses a stale edit instead of silently overwriting (two scorekeepers at once)", async () => {
    const { service, snapshot, slug } = await setup();
    const match = snapshot.matches[0];
    await service.recordResult(slug, match.id, { homeScore: 10, awayScore: 2, expectedVersion: 1 }, ctx);
    await expectCode(
      service.recordResult(slug, match.id, { homeScore: 3, awayScore: 10, expectedVersion: 1 }, ctx),
      "conflict",
    );
  });

  it("marks corrections and keeps the original play time", async () => {
    const { service, snapshot, slug } = await setup();
    const match = snapshot.matches[0];
    const first = await service.recordResult(slug, match.id, { homeScore: 10, awayScore: 2, expectedVersion: 1 }, ctx);
    const corrected = await service.recordResult(
      slug,
      match.id,
      { homeScore: 2, awayScore: 10, expectedVersion: 2, reason: "Swapped" },
      ctx,
    );
    expect(corrected.matches[0].editCount).toBe(1);
    expect(corrected.matches[0].result!.playedAt).toBe(first.matches[0].result!.playedAt);
    const [latest] = await service.history(slug);
    expect(latest).toMatchObject({ type: "corrected", reason: "Swapped", before: { homeScore: 10 } });
  });

  it("locks results once the tournament is finished", async () => {
    const { service, snapshot, slug } = await setup();
    await service.changeStatus(slug, { status: "finished", expectedVersion: 1 }, ctx);
    await expectCode(
      service.recordResult(slug, snapshot.matches[0].id, { homeScore: 10, awayScore: 1, expectedVersion: 1 }, ctx),
      "locked",
    );
  });
});
