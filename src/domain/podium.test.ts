import { describe, expect, it } from "vitest";
import { finalHighlights, podium } from "./podium";
import { computeStandings } from "./standings";
import { makeMatches, makeTeams, play } from "./test-helpers";

const format = { pointsForWin: 3 };

describe("podium", () => {
  it("puts the top three ranks on the steps, best first", () => {
    const teams = makeTeams(["A", "B", "C", "D"]);
    const matches = makeMatches(teams);
    play(matches, "A", "B", 10, 4);
    play(matches, "A", "C", 10, 5);
    play(matches, "A", "D", 10, 6);
    play(matches, "B", "C", 10, 2);
    play(matches, "B", "D", 10, 3);
    play(matches, "C", "D", 10, 9);
    const steps = podium(computeStandings(teams, matches, format));
    expect(steps.map((s) => [s.place, s.rank, s.rows.map((r) => r.team.id)])).toEqual([
      [1, 1, ["A"]],
      [2, 2, ["B"]],
      [3, 3, ["C"]],
    ]);
  });

  it("shares a step between teams level on everything", () => {
    const teams = makeTeams(["A", "B", "C"]);
    const matches = makeMatches(teams);
    // A beats B, B beats C, C beats A, all 10–5: a perfect three-way tie.
    play(matches, "A", "B", 10, 5);
    play(matches, "B", "C", 10, 5);
    play(matches, "C", "A", 10, 5);
    const steps = podium(computeStandings(teams, matches, format));
    expect(steps).toHaveLength(1);
    expect(steps[0].rows).toHaveLength(3);
  });

  it("is empty before any result", () => {
    const teams = makeTeams(["A", "B"]);
    expect(podium(computeStandings(teams, makeMatches(teams), format))).toEqual([]);
  });
});

describe("finalHighlights", () => {
  it("finds the goals, the biggest win, and sole best attack and defence", () => {
    const teams = makeTeams(["A", "B", "C"]);
    const matches = makeMatches(teams);
    play(matches, "A", "B", 10, 8);
    play(matches, "A", "C", 10, 0);
    play(matches, "B", "C", 10, 9);
    const standings = computeStandings(teams, matches, format);
    const h = finalHighlights(standings, matches);
    expect(h.goals).toBe(47);
    expect(h.played).toBe(3);
    expect(h.biggestWin?.margin).toBe(10);
    expect(h.bestAttack?.team.id).toBe("A");
    expect(h.bestDefence?.team.id).toBe("A");
    expect(h.unbeaten.map((r) => r.team.id)).toEqual(["A"]);
  });

  it("names no best attack or defence when it's shared", () => {
    const teams = makeTeams(["A", "B", "C"]);
    const matches = makeMatches(teams);
    play(matches, "A", "B", 10, 5);
    play(matches, "B", "C", 10, 5);
    play(matches, "C", "A", 10, 5);
    const h = finalHighlights(computeStandings(teams, matches, format), matches);
    expect(h.bestAttack).toBeNull();
    expect(h.bestDefence).toBeNull();
    expect(h.unbeaten).toEqual([]);
  });
});
