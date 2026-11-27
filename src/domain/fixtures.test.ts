import { describe, expect, it } from "vitest";
import { generateFixtures, matchCount } from "./fixtures";

const ids = (n: number) => Array.from({ length: n }, (_, i) => `t${i + 1}`);

describe("generateFixtures", () => {
  it.each([2, 3, 4, 5, 6, 7, 8])("pairs every team exactly once for %i teams", (n) => {
    const fixtures = generateFixtures(ids(n));
    expect(fixtures).toHaveLength(matchCount(n, 1));

    const pairs = new Set(fixtures.map((f) => [f.homeTeamId, f.awayTeamId].sort().join("-")));
    expect(pairs.size).toBe(fixtures.length);
    expect(fixtures.every((f) => f.homeTeamId !== f.awayTeamId)).toBe(true);
  });

  it("never schedules a team twice in the same round", () => {
    for (const n of [3, 4, 7, 8]) {
      const fixtures = generateFixtures(ids(n));
      const rounds = new Map<number, string[]>();
      for (const f of fixtures) {
        rounds.set(f.round, [...(rounds.get(f.round) ?? []), f.homeTeamId, f.awayTeamId]);
      }
      for (const teams of rounds.values()) {
        expect(new Set(teams).size).toBe(teams.length);
      }
    }
  });

  it("balances home and away for an even number of teams", () => {
    const fixtures = generateFixtures(ids(8));
    const home = new Map<string, number>();
    for (const f of fixtures) home.set(f.homeTeamId, (home.get(f.homeTeamId) ?? 0) + 1);
    for (const count of home.values()) {
      expect(count).toBeGreaterThanOrEqual(3);
      expect(count).toBeLessThanOrEqual(4);
    }
  });

  it("mirrors the first leg with home and away swapped for double round-robin", () => {
    const fixtures = generateFixtures(ids(4), 2);
    expect(fixtures).toHaveLength(12);
    const firstLeg = fixtures.filter((f) => f.leg === 1);
    const secondLeg = fixtures.filter((f) => f.leg === 2);
    for (const f of firstLeg) {
      expect(secondLeg).toContainEqual(
        expect.objectContaining({ homeTeamId: f.awayTeamId, awayTeamId: f.homeTeamId }),
      );
    }
    expect(Math.min(...secondLeg.map((f) => f.round))).toBeGreaterThan(
      Math.max(...firstLeg.map((f) => f.round)),
    );
  });

  it("assigns a unique, sequential play order", () => {
    const fixtures = generateFixtures(ids(6), 2);
    expect(fixtures.map((f) => f.order)).toEqual(fixtures.map((_, i) => i + 1));
  });

  it("rejects duplicate team ids", () => {
    expect(() => generateFixtures(["a", "a"])).toThrow();
  });
});
