import { describe, expect, it } from "vitest";
import { buildMatrix } from "./matrix";
import { hasClinched } from "./schedule";
import { computeStandings, rankMovement } from "./standings";
import { makeMatches, makeTeams, play } from "./test-helpers";

const format = { pointsForWin: 3 };

describe("computeStandings", () => {
  it("reproduces the brief's leaderboard shape (single round-robin, upper triangle)", () => {
    // Brief matrix, read from the upper triangle: A 4–10 B, A 0–10 C, B 6–10 C.
    const teams = makeTeams(["A", "B", "C"]);
    const matches = makeMatches(teams);
    play(matches, "A", "B", 4, 10);
    play(matches, "A", "C", 0, 10);
    play(matches, "B", "C", 6, 10);

    const table = computeStandings(teams, matches, format);
    expect(table.map((r) => [r.rank, r.team.id, r.won, r.lost, r.points])).toEqual([
      [1, "C", 2, 0, 6],
      [2, "B", 1, 1, 3],
      [3, "A", 0, 2, 0],
    ]);
  });

  it("keeps mirrored matrix cells consistent — the paper sheet's failure mode", () => {
    const teams = makeTeams(["A", "B", "C"]);
    const matches = makeMatches(teams);
    play(matches, "A", "B", 4, 10);

    const rows = buildMatrix(teams, matches, 1, null);
    const ab = rows[0].cells[1];
    const ba = rows[1].cells[0];
    expect(ab).toMatchObject({ kind: "played", goalsFor: 4, goalsAgainst: 10, outcome: "loss" });
    expect(ba).toMatchObject({ kind: "played", goalsFor: 10, goalsAgainst: 4, outcome: "win" });
    expect(rows[0].cells[0]).toEqual({ kind: "self" });
  });

  it("breaks a points tie on head-to-head before goal difference", () => {
    const teams = makeTeams(["A", "B", "C"]);
    const matches = makeMatches(teams);
    play(matches, "A", "B", 10, 9); // A beats B narrowly
    play(matches, "B", "C", 10, 0); // B thrashes C (big goal difference)
    play(matches, "C", "A", 10, 8); // C beats A → everyone on 3 points

    const table = computeStandings(teams, matches, format);
    expect(table.every((r) => r.points === 3)).toBe(true);
    // All three are 1–0 against each other in head-to-head, so it falls through to goal difference.
    expect(table[0].team.id).toBe("B");
    expect(table[0].tiebreak).toEqual({ over: table[1].team.id, reason: "goal_difference" });
  });

  it("uses head-to-head when two teams are level on points", () => {
    const teams = makeTeams(["A", "B", "C", "D"]);
    const matches = makeMatches(teams);
    play(matches, "A", "B", 10, 9); // A beats B head-to-head
    play(matches, "B", "C", 10, 0); // B racks up goal difference
    play(matches, "D", "A", 10, 1); // A loses heavily
    play(matches, "D", "B", 10, 0);
    play(matches, "D", "C", 10, 0);
    // A and B both have 3 points; B has the better goal difference, A won the meeting.
    const table = computeStandings(teams, matches, format);
    const a = table.findIndex((r) => r.team.id === "A");
    const b = table.findIndex((r) => r.team.id === "B");
    expect(a).toBeLessThan(b);
    expect(table[a].tiebreak?.reason).toBe("head_to_head");
    expect(table[b].tiebreakBehind).toEqual({ under: "A", reason: "head_to_head" });
  });

  it("shares a rank when teams are level on every tiebreaker", () => {
    const teams = makeTeams(["A", "B", "C", "D"]);
    const matches = makeMatches(teams);
    play(matches, "A", "C", 10, 5);
    play(matches, "B", "D", 10, 5);

    const table = computeStandings(teams, matches, format);
    expect(table.slice(0, 2).map((r) => [r.rank, r.sharedRank])).toEqual([
      [1, true],
      [1, true],
    ]);
    expect(table[2].rank).toBe(3);
  });

  it("tracks the last five results as form, oldest first", () => {
    const teams = makeTeams(["A", "B", "C", "D", "E", "F", "G"]);
    const matches = makeMatches(teams);
    play(matches, "A", "B", 10, 1);
    play(matches, "A", "C", 1, 10);
    play(matches, "A", "D", 10, 1);
    play(matches, "A", "E", 10, 1);
    play(matches, "A", "F", 1, 10);
    play(matches, "A", "G", 10, 1);
    const a = computeStandings(teams, matches, format).find((r) => r.team.id === "A")!;
    expect(a.form).toEqual(["loss", "win", "win", "loss", "win"]);
    expect(a.played).toBe(6);
  });

  it("treats an empty tournament as everyone level, ordered by seed", () => {
    const teams = makeTeams(["A", "B", "C"]);
    const table = computeStandings(teams, makeMatches(teams), format);
    expect(table.map((r) => r.team.id)).toEqual(["A", "B", "C"]);
    expect(table.every((r) => r.rank === 1 && r.sharedRank)).toBe(true);
  });
});

describe("rankMovement", () => {
  it("reports how each team moved since the latest result", () => {
    const teams = makeTeams(["A", "B", "C"]);
    const matches = makeMatches(teams);
    play(matches, "A", "B", 10, 2); // A top
    play(matches, "C", "A", 10, 0); // C overtakes A on head-to-head
    const movement = rankMovement(teams, matches, format);
    expect(movement.get("C")).toBe(1);
    expect(movement.get("A")).toBe(-1);
  });
});

describe("hasClinched", () => {
  it("is true only when nobody can catch the leader on points", () => {
    const teams = makeTeams(["A", "B", "C"]);
    const matches = makeMatches(teams);
    play(matches, "A", "B", 10, 2);
    expect(hasClinched(computeStandings(teams, matches, format), matches, format)).toBe(false);
    play(matches, "A", "C", 10, 2);
    // A has 6; B and C can reach at most 3.
    expect(hasClinched(computeStandings(teams, matches, format), matches, format)).toBe(true);
  });
});
