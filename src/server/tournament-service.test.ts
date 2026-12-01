import { describe, expect, it } from "vitest";
import { ClearResultSchema, CreateTournamentSchema, RecordResultSchema, type TournamentChangedEvent } from "@/contracts";
import { computeStandings } from "@/domain";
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

  it("finishes the tournament when the last fixture's score comes in", async () => {
    const { service, snapshot, slug } = await setup();
    let current = snapshot;
    for (const [i, match] of snapshot.matches.entries()) {
      expect(current.tournament.status).toBe("active");
      current = await service.recordResult(
        slug,
        match.id,
        { homeScore: 10, awayScore: i, expectedVersion: match.version, actor: "Alex" },
        ctx,
      );
    }
    expect(current.tournament.status).toBe("finished");
    const last = snapshot.matches.at(-1)!;
    const [finished, recorded] = await service.history(slug);
    expect(finished).toMatchObject({ type: "finished", matchId: last.id, actor: "Alex" });
    expect(recorded).toMatchObject({ type: "recorded", matchId: last.id });
  });

  it("lets the final score be undone right away, which reopens the tournament", async () => {
    let clock = new Date("2026-12-01T12:00:00Z");
    const service = createTournamentService({
      repo: new MemoryTournamentRepository(),
      publisher: { publish: async () => {} },
      now: () => clock,
    });
    const { matches, tournament } = await service.createTournament({
      name: "Two",
      pin: "4321",
      format: { targetScore: 10, legs: 1 },
      teams: [
        { name: "Team A", members: ["Ann"], color: "green" },
        { name: "Team B", members: ["Bo"], color: "pink" },
      ],
    });
    const [match] = matches;
    const slug = tournament.slug;
    const play = () =>
      service.recordResult(slug, match.id, { homeScore: 10, awayScore: 4, expectedVersion: 1, actor: "Ann" }, ctx);
    const undo = () => service.clearResult(slug, match.id, { expectedVersion: 2, reason: "Undo", actor: "Ann" }, ctx);

    expect((await play()).tournament.status).toBe("finished");
    clock = new Date(clock.getTime() + 5_000);
    const undone = await undo();
    expect(undone.tournament.status).toBe("active");
    expect(undone.matches[0].result).toBeNull();
    const [reopened] = await service.history(slug);
    expect(reopened).toMatchObject({ type: "reopened", matchId: match.id, reason: "Undo" });

    // Too late: only the scorekeeper can reopen now.
    await service.recordResult(slug, match.id, { homeScore: 10, awayScore: 4, expectedVersion: 3, actor: "Ann" }, ctx);
    clock = new Date(clock.getTime() + 5 * 60_000);
    await expectCode(
      service.clearResult(slug, match.id, { expectedVersion: 4, reason: "Undo", actor: "Ann" }, ctx),
      "locked",
    );
  });

  it("doesn't lock again on its own when the scorekeeper reopens to correct a score", async () => {
    const { service, snapshot, slug } = await setup();
    let current = snapshot;
    for (const match of snapshot.matches) {
      current = await service.recordResult(
        slug,
        match.id,
        { homeScore: 10, awayScore: 3, expectedVersion: match.version, actor: "Alex" },
        ctx,
      );
    }
    current = await service.changeStatus(
      slug,
      { status: "active", expectedVersion: current.tournament.version },
      ctx,
    );
    const match = current.matches[0];
    const corrected = await service.recordResult(
      slug,
      match.id,
      { homeScore: 3, awayScore: 10, expectedVersion: match.version, actor: "Scorekeeper", reason: "Swapped" },
      ctx,
    );
    expect(corrected.tournament.status).toBe("active");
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

describe("removing a team from an active tournament", () => {
  it("deletes the team and its fixtures, removes points won against it, compacts match order, and logs an audit event", async () => {
    const { service, snapshot, events, slug } = await setup();
    const [teamA, teamB, teamC] = snapshot.teams;

    // Record Team A beating Team C (10-4) and Team B beating Team C (10-7).
    const aVsC = snapshot.matches.find(
      (m) =>
        (m.homeTeamId === teamA.id && m.awayTeamId === teamC.id) ||
        (m.homeTeamId === teamC.id && m.awayTeamId === teamA.id),
    )!;
    const bVsC = snapshot.matches.find(
      (m) =>
        (m.homeTeamId === teamB.id && m.awayTeamId === teamC.id) ||
        (m.homeTeamId === teamC.id && m.awayTeamId === teamB.id),
    )!;

    let current = await service.recordResult(
      slug,
      aVsC.id,
      {
        homeScore: aVsC.homeTeamId === teamA.id ? 10 : 4,
        awayScore: aVsC.homeTeamId === teamA.id ? 4 : 10,
        expectedVersion: aVsC.version,
        actor: "Ann",
      },
      ctx,
    );
    current = await service.recordResult(
      slug,
      bVsC.id,
      {
        homeScore: bVsC.homeTeamId === teamB.id ? 10 : 7,
        awayScore: bVsC.homeTeamId === teamB.id ? 7 : 10,
        expectedVersion: bVsC.version,
        actor: "Cy",
      },
      ctx,
    );

    const beforeStandings = computeStandings(current.teams, current.matches, current.tournament.format);
    expect(beforeStandings.find((r) => r.team.id === teamA.id)?.points).toBe(3);
    expect(beforeStandings.find((r) => r.team.id === teamB.id)?.points).toBe(3);

    const after = await service.removeTeam(
      slug,
      teamC.id,
      { expectedVersion: current.tournament.version, reason: "Dropped out" },
      ctx,
    );

    expect(after.teams.map((t) => t.id)).toEqual([teamA.id, teamB.id]);
    expect(after.matches).toHaveLength(1);
    expect(after.matches[0].order).toBe(1);
    expect(after.matches[0].result).toBeNull();

    const afterStandings = computeStandings(after.teams, after.matches, after.tournament.format);
    expect(afterStandings.every((r) => r.points === 0 && r.played === 0)).toBe(true);

    expect(events.at(-1)).toEqual({ slug, version: after.tournament.version });
    const [latest] = await service.history(slug);
    expect(latest).toMatchObject({
      type: "removed",
      actor: "Scorekeeper",
      reason: "Team C · 2 results voided (6 pts removed) · “Dropped out”",
    });
  });

  it("refuses removal when only 2 teams remain, when stale, or when finished", async () => {
    const { service, snapshot, slug } = await setup();
    const [teamA, , teamC] = snapshot.teams;

    // Stale version conflict
    const match = snapshot.matches[0];
    const updated = await service.recordResult(
      slug,
      match.id,
      { homeScore: 10, awayScore: 2, expectedVersion: match.version, actor: "Ann" },
      ctx,
    );
    await expectCode(service.removeTeam(slug, teamC.id, { expectedVersion: 1 }, ctx), "conflict");

    // Removing down to 2 succeeds, then removing a 2nd time fails validation
    const twoLeft = await service.removeTeam(slug, teamC.id, { expectedVersion: updated.tournament.version }, ctx);
    expect(twoLeft.teams).toHaveLength(2);
    await expectCode(
      service.removeTeam(slug, teamA.id, { expectedVersion: twoLeft.tournament.version }, ctx),
      "validation",
    );

    // Locked when finished
    const finished = await service.changeStatus(
      slug,
      { status: "finished", expectedVersion: twoLeft.tournament.version },
      ctx,
    );
    await expectCode(
      service.removeTeam(slug, teamA.id, { expectedVersion: finished.tournament.version }, ctx),
      "locked",
    );
  });
});

describe("deleting a tournament", () => {
  it("deletes a tournament in active, finished, or registration phase and broadcasts invalidation", async () => {
    const { service, snapshot, events, slug } = await setup();
    await expectCode(service.deleteTournament(slug, { expectedVersion: 99 }), "conflict");

    await service.deleteTournament(slug, { expectedVersion: snapshot.tournament.version });
    expect(events.at(-1)).toEqual({ slug, version: snapshot.tournament.version + 1 });
    await expectCode(service.getSnapshot(slug), "not_found");
    expect(await service.listSummaries()).toEqual([]);

    // Also works during registration phase
    const reg = await service.createTournament({
      name: "Open Sign-ups",
      pin: "1234",
      format: { targetScore: 10, legs: 1 },
      teams: [],
      registration: { closesAt: null, maxTeams: 4 },
    });
    await service.deleteTournament(reg.tournament.slug, { expectedVersion: reg.tournament.version });
    await expectCode(service.getSnapshot(reg.tournament.slug), "not_found");
  });
});
