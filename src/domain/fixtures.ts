import type { Match } from "./types";

export type FixtureDraft = Pick<Match, "homeTeamId" | "awayTeamId" | "leg" | "round" | "order">;

const BYE = "__bye__";

/**
 * Round-robin schedule using the circle method.
 *
 * - Every pair meets exactly once per leg.
 * - Each round, every team plays at most once (odd counts get a bye).
 * - Home/away is balanced greedily so no team is always listed first.
 * - Leg 2 mirrors leg 1 with home and away swapped.
 */
export function generateFixtures(teamIds: string[], legs: 1 | 2 = 1): FixtureDraft[] {
  if (new Set(teamIds).size !== teamIds.length) {
    throw new Error("Team ids must be unique");
  }
  if (teamIds.length < 2) return [];

  const slots = teamIds.length % 2 === 0 ? [...teamIds] : [...teamIds, BYE];
  const n = slots.length;
  const roundsPerLeg = n - 1;
  const firstLeg: Array<{ home: string; away: string; round: number }> = [];

  const homeCount = new Map<string, number>(teamIds.map((id) => [id, 0]));

  let rotation = slots;
  for (let round = 0; round < roundsPerLeg; round++) {
    for (let i = 0; i < n / 2; i++) {
      const a = rotation[i];
      const b = rotation[n - 1 - i];
      if (a === BYE || b === BYE) continue;
      // Give "home" to whoever has had it least, alternating on ties.
      const diff = homeCount.get(a)! - homeCount.get(b)!;
      const aIsHome = diff === 0 ? (round + i) % 2 === 0 : diff < 0;
      const [home, away] = aIsHome ? [a, b] : [b, a];
      homeCount.set(home, homeCount.get(home)! + 1);
      firstLeg.push({ home, away, round: round + 1 });
    }
    // Keep the first slot fixed, rotate the rest clockwise.
    rotation = [rotation[0], rotation[n - 1], ...rotation.slice(1, n - 1)];
  }

  const fixtures: FixtureDraft[] = firstLeg.map((f, index) => ({
    homeTeamId: f.home,
    awayTeamId: f.away,
    leg: 1,
    round: f.round,
    order: index + 1,
  }));

  if (legs === 2) {
    firstLeg.forEach((f, index) => {
      fixtures.push({
        homeTeamId: f.away,
        awayTeamId: f.home,
        leg: 2,
        round: f.round + roundsPerLeg,
        order: firstLeg.length + index + 1,
      });
    });
  }

  return fixtures;
}

export function matchCount(teamCount: number, legs: 1 | 2): number {
  return ((teamCount * (teamCount - 1)) / 2) * legs;
}
