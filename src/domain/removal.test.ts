import { describe, expect, it } from "vitest";
import { formatRemovalAudit, parseRemovalAudit, previewTeamRemoval } from "./removal";
import { makeMatches, makeSnapshot, makeTeams, play } from "./test-helpers";

describe("previewTeamRemoval", () => {
  it("computes point deductions, voided scores, and rank/leader shifts accurately", () => {
    const teams = makeTeams(["A", "B", "C", "D"]);
    const matches = makeMatches(teams, 1);
    // A beats D (10-4) and C beats D (10-7); B beats C (10-5); D beats B (10-8).
    // Before removing D: A=3 (1W 0L), B=3 (1W 1L), C=3 (1W 1L), D=3 (1W 2L) -> all on 3 pts.
    // Let's also give A a win over B so A leads on 6 pts before, and B beats C -> wait:
    // Give B wins over C (3 pts), A wins over D (3 pts) and C (3 pts) -> A=6 (#1), B=3 (#2), C=3 (#3 via beat D), D=0 (#4)
    play(matches, "A", "D", 10, 4);
    play(matches, "C", "D", 10, 7);
    play(matches, "B", "C", 10, 5);
    play(matches, "D", "B", 10, 8);
    // Before: A=3 (1-0, +6), B=3 (1-1, +3), C=3 (1-1, -2), D=3 (1-2, -7)
    // Add B beating A so B=6 (#1), A=3, C=3, D=3.
    play(matches, "B", "A", 10, 6);

    const snapshot = makeSnapshot(teams, matches);
    const impact = previewTeamRemoval(snapshot, "D")!;

    expect(impact).not.toBeNull();
    expect(impact.canRemove).toBe(true);
    expect(impact.blockedReason).toBeNull();
    expect(impact.remainingTeamCount).toBe(3);
    expect(impact.totalMatchesRemoved).toBe(3);
    expect(impact.playedMatchesRemoved).toBe(3);
    expect(impact.upcomingMatchesRemoved).toBe(0);
    expect(impact.totalPointsRemoved).toBe(6); // A (-3) and C (-3)
    expect(impact.leaderChange).toBeNull(); // B stays #1 before (6 pts) and after (6 pts)

    // Sorted by most points lost first: A (-3), C (-3), B (0 — loss wiped)
    expect(impact.affectedTeams.map((t) => [t.team.id, t.pointsDelta])).toEqual([
      ["A", -3],
      ["C", -3],
      ["B", 0],
    ]);

    const impactA = impact.affectedTeams.find((t) => t.team.id === "A")!;
    expect(impactA.pointsBefore).toBe(3);
    expect(impactA.pointsAfter).toBe(0);
    expect(impactA.voidedMatches).toHaveLength(1);
    expect(impactA.voidedMatches[0]).toMatchObject({
      outcome: "win",
      goalsFor: 10,
      goalsAgainst: 4,
      pointsLost: 3,
    });

    const impactB = impact.affectedTeams.find((t) => t.team.id === "B")!;
    expect(impactB.pointsBefore).toBe(6);
    expect(impactB.pointsAfter).toBe(6);
    expect(impactB.lostBefore).toBe(1);
    expect(impactB.lostAfter).toBe(0);
    expect(impactB.voidedMatches[0]).toMatchObject({
      outcome: "loss",
      goalsFor: 8,
      goalsAgainst: 10,
      pointsLost: 0,
    });
  });

  it("detects a leader change when the leader's only advantage came from beating the removed team", () => {
    // A beats D (10-2) and A beats C (10-2) -> A=6 (#1); B beats A (10-8) -> B=3 (#2); C beats D (10-4) -> C=3.
    // Removing C deducts 3 pts from A -> A=3, B=3. B beat A head-to-head, so B takes 1st place.
    const four = makeTeams(["A", "B", "C", "D"]);
    const m = makeMatches(four, 1);
    play(m, "A", "D", 10, 2);
    play(m, "A", "C", 10, 2);
    play(m, "B", "A", 10, 8);
    play(m, "C", "D", 10, 4);

    const impact = previewTeamRemoval(makeSnapshot(four, m), "C")!;
    expect(impact.leaderChange).not.toBeNull();
    expect(impact.leaderChange!.before.map((t) => t.id)).toEqual(["A"]);
    expect(impact.leaderChange!.after.map((t) => t.id)).toEqual(["B"]);
    expect(impact.affectedTeams.find((t) => t.team.id === "A")?.rankDelta).toBe(-1); // dropped 1st -> 2nd
  });

  it("handles double round-robin (-6 pts when an opponent won both legs)", () => {
    const teams = makeTeams(["A", "B", "C"]);
    const matches = makeMatches(teams, 2);
    play(matches, "A", "C", 10, 3);
    play(matches, "C", "A", 5, 10);

    const snapshot = makeSnapshot(teams, matches);
    snapshot.tournament.format.legs = 2;

    const impact = previewTeamRemoval(snapshot, "C")!;
    expect(impact.playedMatchesRemoved).toBe(2);
    expect(impact.upcomingMatchesRemoved).toBe(2);
    expect(impact.totalPointsRemoved).toBe(6);
    expect(impact.affectedTeams[0]).toMatchObject({
      pointsBefore: 6,
      pointsAfter: 0,
      pointsDelta: -6,
    });
    expect(impact.affectedTeams[0].voidedMatches).toHaveLength(2);
    expect(impact.clearsAllResults).toBe(true);
  });

  it("reports 0 points removed and completesAllMatches when remaining fixtures are already played", () => {
    const teams = makeTeams(["A", "B", "C"]);
    const matches = makeMatches(teams, 1);
    play(matches, "A", "B", 10, 6);

    const impact = previewTeamRemoval(makeSnapshot(teams, matches), "C")!;
    expect(impact.playedMatchesRemoved).toBe(0);
    expect(impact.upcomingMatchesRemoved).toBe(2);
    expect(impact.totalPointsRemoved).toBe(0);
    expect(impact.affectedTeams).toEqual([]);
    expect(impact.completesAllMatches).toBe(true);
    expect(impact.clearsAllResults).toBe(false);
  });

  it("blocks removal when only 2 teams remain, or tournament is finished or in registration", () => {
    const two = makeTeams(["A", "B"]);
    const twoImpact = previewTeamRemoval(makeSnapshot(two, makeMatches(two, 1)), "A")!;
    expect(twoImpact.canRemove).toBe(false);
    expect(twoImpact.blockedReason).toBe("min_teams");

    const three = makeTeams(["A", "B", "C"]);
    const finished = makeSnapshot(three, makeMatches(three, 1));
    finished.tournament.status = "finished";
    expect(previewTeamRemoval(finished, "A")!.blockedReason).toBe("finished");

    const reg = makeSnapshot(three, []);
    reg.tournament.status = "registration";
    expect(previewTeamRemoval(reg, "A")!.blockedReason).toBe("registration");

    expect(previewTeamRemoval(finished, "unknown")).toBeNull();
  });
});

describe("removal audit formatting", () => {
  it("formats and parses team name, voided summary, and optional reason", () => {
    const withPoints = formatRemovalAudit(
      "Pixel Pushers",
      { playedMatchesRemoved: 3, totalPointsRemoved: 9 },
      "Dropped out",
    );
    expect(withPoints).toBe("Pixel Pushers · 3 results voided (9 pts removed) · “Dropped out”");
    expect(parseRemovalAudit(withPoints)).toEqual({
      teamName: "Pixel Pushers",
      detail: "3 results voided (9 pts removed) · “Dropped out”",
    });

    const zeroPoints = formatRemovalAudit("Rod Rockets", { playedMatchesRemoved: 1, totalPointsRemoved: 0 });
    expect(parseRemovalAudit(zeroPoints)).toEqual({
      teamName: "Rod Rockets",
      detail: "1 result voided (0 pts lost)",
    });

    const unplayed = formatRemovalAudit("Spin City", { playedMatchesRemoved: 0, totalPointsRemoved: 0 });
    expect(parseRemovalAudit(unplayed)).toEqual({
      teamName: "Spin City",
      detail: "No scores affected",
    });
  });
});
