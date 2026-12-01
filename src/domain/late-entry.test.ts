import { describe, expect, it } from "vitest";
import { addLateFixtures } from "./late-entry";
import { makeMatches, makeTeams, play } from "./test-helpers";
import type { Match } from "./types";

const ids = () => {
  let n = 0;
  return () => `late${++n}`;
};
const pair = (m: Match) => [m.homeTeamId, m.awayTeamId].sort().join("-");
const involves = (m: Match, team: string) => m.homeTeamId === team || m.awayTeamId === team;

describe("addLateFixtures", () => {
  it("gives the newcomer one match against every team, and leaves played matches exactly as they were", () => {
    const teams = makeTeams(["A", "B", "C", "D"]);
    const matches = makeMatches(teams);
    play(matches, matches[0].homeTeamId, matches[0].awayTeamId, 10, 4);
    play(matches, matches[1].homeTeamId, matches[1].awayTeamId, 7, 10);
    const played = matches.filter((m) => m.result).map((m) => structuredClone(m));

    const next = addLateFixtures(matches, "E", ["A", "B", "C", "D"], 1, ids());

    expect(next).toHaveLength(10);
    expect(next.filter((m) => involves(m, "E")).map(pair).sort()).toEqual(["A-E", "B-E", "C-E", "D-E"]);
    for (const m of played) expect(next.find((x) => x.id === m.id)).toEqual(m);
    expect(next.map((m) => m.order)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(new Set(next.map((m) => m.id)).size).toBe(10);
  });

  it("keeps the match that's up next, then works the newcomer in soon", () => {
    const teams = makeTeams(["A", "B", "C", "D"]);
    const matches = makeMatches(teams);
    play(matches, matches[0].homeTeamId, matches[0].awayTeamId, 10, 4);
    const upNext = matches[1];

    const queue = addLateFixtures(matches, "E", ["A", "B", "C", "D"], 1, ids()).filter((m) => !m.result);

    expect(queue[0].id).toBe(upNext.id);
    expect(involves(queue[1], "E")).toBe(true);
  });

  it.each([3, 4, 5, 6, 7])("never has the newcomer play twice in a row (%i teams in)", (count) => {
    const teams = makeTeams(["A", "B", "C", "D", "E", "F", "G"].slice(0, count));
    const queue = addLateFixtures(makeMatches(teams), "Z", teams.map((t) => t.id), 1, ids());
    queue.forEach((match, i) => {
      if (i > 0) expect(involves(match, "Z") && involves(queue[i - 1], "Z"), `match #${match.order}`).toBe(false);
    });
  });

  // With fewer teams every match involves most of them, so someone always has a neighbouring game.
  it.each([5, 6, 7])("never has anyone play twice in a row around a new match (%i teams in)", (count) => {
    const teams = makeTeams(["A", "B", "C", "D", "E", "F", "G"].slice(0, count));
    const matches = makeMatches(teams);
    const queue = addLateFixtures(matches, "Z", teams.map((t) => t.id), 1, ids());

    queue.forEach((match, i) => {
      if (!involves(match, "Z")) return;
      for (const neighbour of [queue[i - 1], queue[i + 1]]) {
        if (!neighbour) continue;
        const shared = [match.homeTeamId, match.awayTeamId].filter((t) => involves(neighbour, t));
        expect(shared, `around match #${match.order}`).toEqual([]);
      }
    });
  });

  it("adds a home and an away match per opponent in a double round-robin, leg 1 first", () => {
    const teams = makeTeams(["A", "B", "C"]);
    const matches = makeMatches(teams, 2);
    const added = addLateFixtures(matches, "D", ["A", "B", "C"], 2, ids()).filter((m) => involves(m, "D"));

    expect(added).toHaveLength(6);
    expect(added.filter((m) => m.homeTeamId === "D")).toHaveLength(3);
    const lastLeg1 = Math.max(...added.filter((m) => m.leg === 1).map((m) => m.order));
    const firstLeg2 = Math.min(...added.filter((m) => m.leg === 2).map((m) => m.order));
    expect(lastLeg1).toBeLessThan(firstLeg2);
  });

  it("puts the newcomer's matches on at the end when everything else is played", () => {
    const teams = makeTeams(["A", "B"]);
    const matches = makeMatches(teams);
    play(matches, "A", "B", 10, 8);

    const next = addLateFixtures(matches, "C", ["A", "B"], 1, ids());

    expect(next.map((m) => m.order)).toEqual([1, 2, 3]);
    expect(next[0].result).not.toBeNull();
    expect(next.slice(1).every((m) => involves(m, "C") && !m.result)).toBe(true);
  });
});
