import { describe, expect, it } from "vitest";
import { perspective, resultFromWinner, validateScore } from "./result";
import type { Match } from "./types";

const format = { targetScore: 10 };

describe("validateScore", () => {
  it.each([
    [10, 0],
    [9, 10],
    [10, 8],
  ])("accepts %i–%i", (home, away) => {
    expect(validateScore(home, away, format)).toBeNull();
  });

  it.each([
    [10, 10, "draw"],
    [8, 9, "no_winner"],
    [11, 3, "out_of_range"],
    [-1, 10, "out_of_range"],
    [10, 2.5, "not_integer"],
  ])("rejects %i–%i (%s)", (home, away, code) => {
    expect(validateScore(home, away, format)?.code).toBe(code);
  });

  it("respects a custom target score", () => {
    expect(validateScore(5, 3, { targetScore: 5 })).toBeNull();
    expect(validateScore(10, 3, { targetScore: 5 })?.code).toBe("out_of_range");
  });
});

describe("perspective", () => {
  const match: Match = {
    id: "m1",
    homeTeamId: "A",
    awayTeamId: "B",
    leg: 1,
    round: 1,
    order: 1,
    version: 1,
    editCount: 0,
    result: { homeScore: 4, awayScore: 10, playedAt: "2026-11-27T10:00:00Z" },
  };

  it("reads the score from either team's point of view", () => {
    expect(perspective(match, "A")).toEqual({ goalsFor: 4, goalsAgainst: 10, outcome: "loss" });
    expect(perspective(match, "B")).toEqual({ goalsFor: 10, goalsAgainst: 4, outcome: "win" });
  });

  it("is null for unplayed matches", () => {
    expect(perspective({ ...match, result: null }, "A")).toBeNull();
  });
});

describe("resultFromWinner", () => {
  it("maps the two-tap entry (winner + loser goals) onto home/away", () => {
    const fixture = { homeTeamId: "A", awayTeamId: "B" };
    expect(resultFromWinner(fixture, "B", 4, 10)).toEqual({ homeScore: 4, awayScore: 10 });
    expect(resultFromWinner(fixture, "A", 7, 10)).toEqual({ homeScore: 10, awayScore: 7 });
  });
});
