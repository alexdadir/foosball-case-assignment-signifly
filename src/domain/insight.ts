import { involves, opponentOf, perspective, type Outcome } from "./result";
import { hasClinched, playedMatches, teamQueue } from "./schedule";
import { computeStandings, type StandingRow } from "./standings";
import type { Match, TournamentSnapshot } from "./types";

/**
 * What one result means for one team: the facts behind "two in a row",
 * "up to 2nd" or "nobody can catch you now".
 *
 * Derived from the snapshot with the same functions as the standings, so a
 * celebration can never disagree with the table it sits on top of.
 */
export type ResultInsight = {
  matchId: string;
  teamId: string;
  opponentId: string;
  outcome: Outcome;
  goalsFor: number;
  goalsAgainst: number;
  /** Results in a row with this outcome, ending with this match. Always at least 1. */
  streak: number;
  /** The opposite run this result just ended: 3 when a win snaps three losses in a row. */
  endedStreak: number;
  /** The team's record after this match. */
  played: number;
  won: number;
  lost: number;
  /** Up to the last five outcomes, oldest first, ending with this match. */
  form: Outcome[];
  rank: number;
  sharedRank: boolean;
  /** Rank going into this match; `null` when the team hadn't played yet (everyone is level then). */
  previousRank: number | null;
  /** The opponent was alone at the top of the table going into this match. */
  opponentWasLeader: boolean;
  /** This result settled the title: the team is alone on top and can no longer be caught. */
  clinched: boolean;
  /** The team's next unplayed match, with how many matches are ahead of it on the table. */
  next: { matchId: string; opponentId: string; ahead: number } | null;
};

/**
 * Everything is measured as of this match: results entered after it are set
 * aside, so the streak, the table and "what's next" all describe the same
 * moment — the one a celebration is about.
 */
export function resultInsight(snapshot: TournamentSnapshot, matchId: string, teamId: string): ResultInsight | null {
  const { teams, matches, tournament } = snapshot;
  const match = matches.find((m) => m.id === matchId);
  const score = match ? perspective(match, teamId) : null;
  if (!match || !score || !involves(match, teamId)) return null;

  const format = tournament.format;
  const opponentId = opponentOf(match, teamId);

  // The tournament right after this result, and right before it.
  const chronological = playedMatches(matches).reverse();
  const later = new Set(chronological.slice(chronological.findIndex((m) => m.id === matchId) + 1).map((m) => m.id));
  const asOf = matches.map((m) => (later.has(m.id) ? { ...m, result: null } : m));
  const beforeMatches = asOf.map((m) => (m.id === matchId ? { ...m, result: null } : m));

  const outcomes = playedMatches(asOf)
    .filter((m) => involves(m, teamId))
    .reverse()
    .map((m) => perspective(m, teamId)!.outcome);
  const streak = trailingRun(outcomes, score.outcome);
  const endedStreak = streak === 1 ? trailingRun(outcomes.slice(0, -1), opposite(score.outcome)) : 0;

  const before = computeStandings(teams, beforeMatches, format);
  const after = computeStandings(teams, asOf, format);
  const rowBefore = before.find((r) => r.team.id === teamId)!;
  const row = after.find((r) => r.team.id === teamId)!;

  const [next] = teamQueue(asOf, teamId);

  return {
    matchId,
    teamId,
    opponentId,
    outcome: score.outcome,
    goalsFor: score.goalsFor,
    goalsAgainst: score.goalsAgainst,
    streak,
    endedStreak,
    played: row.played,
    won: row.won,
    lost: row.lost,
    form: outcomes.slice(-5),
    rank: row.rank,
    sharedRank: row.sharedRank,
    previousRank: rowBefore.played > 0 ? rowBefore.rank : null,
    opponentWasLeader: isSoleLeader(before, opponentId),
    clinched: holdsTitle(after, asOf, teamId, format) && !holdsTitle(before, beforeMatches, teamId, format),
    next: next ? { matchId: next.match.id, opponentId: opponentOf(next.match, teamId), ahead: next.ahead } : null,
  };
}

function isSoleLeader(standings: StandingRow[], teamId: string): boolean {
  const row = standings.find((r) => r.team.id === teamId);
  return Boolean(row && row.rank === 1 && !row.sharedRank && row.played > 0);
}

/** Alone on top, and either nobody can catch up on points or there is nothing left to play. */
function holdsTitle(
  standings: StandingRow[],
  matches: Match[],
  teamId: string,
  format: TournamentSnapshot["tournament"]["format"],
): boolean {
  if (!isSoleLeader(standings, teamId)) return false;
  return hasClinched(standings, matches, format) || matches.every((m) => m.result !== null);
}

function trailingRun(outcomes: Outcome[], outcome: Outcome): number {
  let run = 0;
  for (let i = outcomes.length - 1; i >= 0 && outcomes[i] === outcome; i--) run += 1;
  return run;
}

function opposite(outcome: Outcome): Outcome {
  return outcome === "win" ? "loss" : "win";
}
