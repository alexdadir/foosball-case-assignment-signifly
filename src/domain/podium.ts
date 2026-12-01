import { winnerId } from "./result";
import type { StandingRow } from "./standings";
import type { Match } from "./types";

/**
 * One step of the podium. Teams level on everything share a step ("=1st"),
 * so a step can hold more than one team, and `rank` (not the step's position)
 * is what the label says: two co-champions are followed by "3rd", not "2nd".
 */
export type PodiumStep = {
  /** 1 is the tallest step in the middle, 2 the left, 3 the right. */
  place: 1 | 2 | 3;
  rank: number;
  rows: StandingRow[];
};

/** The top three ranks of the final table as podium steps, best first. Empty before any result. */
export function podium(standings: StandingRow[]): PodiumStep[] {
  if (!standings.some((r) => r.played > 0)) return [];
  const steps: PodiumStep[] = [];
  for (const row of standings) {
    const step = steps.find((s) => s.rank === row.rank);
    if (step) step.rows.push(row);
    else if (steps.length < 3) steps.push({ place: (steps.length + 1) as 1 | 2 | 3, rank: row.rank, rows: [row] });
  }
  return steps;
}

export type FinalHighlights = {
  goals: number;
  played: number;
  /** The most one-sided result; the earliest one when several share the margin. */
  biggestWin: { match: Match; margin: number } | null;
  /** Most goals scored. `null` when two or more teams share the top. */
  bestAttack: StandingRow | null;
  /** Fewest goals conceded. `null` when two or more teams share it. */
  bestDefence: StandingRow | null;
  /** Teams that never lost a match. */
  unbeaten: StandingRow[];
};

/** The facts worth a line on the final screen, all derived from the results. */
export function finalHighlights(standings: StandingRow[], matches: Match[]): FinalHighlights {
  const played = matches
    .filter((m) => m.result)
    .sort((a, b) => a.result!.playedAt.localeCompare(b.result!.playedAt));
  let biggestWin: FinalHighlights["biggestWin"] = null;
  for (const match of played) {
    const margin = Math.abs(match.result!.homeScore - match.result!.awayScore);
    if (winnerId(match) && (!biggestWin || margin > biggestWin.margin)) biggestWin = { match, margin };
  }
  const active = standings.filter((r) => r.played > 0);
  return {
    goals: played.reduce((sum, m) => sum + m.result!.homeScore + m.result!.awayScore, 0),
    played: played.length,
    biggestWin,
    bestAttack: soleBest(active, (r) => r.goalsFor),
    bestDefence: soleBest(active, (r) => -r.goalsAgainst),
    unbeaten: active.filter((r) => r.lost === 0),
  };
}

function soleBest(rows: StandingRow[], score: (r: StandingRow) => number): StandingRow | null {
  if (rows.length === 0) return null;
  const best = Math.max(...rows.map(score));
  const top = rows.filter((r) => score(r) === best);
  return top.length === 1 ? top[0] : null;
}
