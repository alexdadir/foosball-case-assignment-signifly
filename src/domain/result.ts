import type { Match, MatchResult, TournamentFormat } from "./types";

export type ResultValidationError =
  | { code: "not_integer"; message: string }
  | { code: "out_of_range"; message: string }
  | { code: "no_winner"; message: string }
  | { code: "draw"; message: string };

/**
 * A foosball game ends when one team reaches the target score, so a valid
 * result is always exactly `{ winner: target, loser: 0..target-1 }`.
 */
export function validateScore(
  homeScore: number,
  awayScore: number,
  format: Pick<TournamentFormat, "targetScore">,
): ResultValidationError | null {
  const { targetScore } = format;
  if (!Number.isInteger(homeScore) || !Number.isInteger(awayScore)) {
    return { code: "not_integer", message: "Scores must be whole numbers." };
  }
  if (homeScore < 0 || awayScore < 0 || homeScore > targetScore || awayScore > targetScore) {
    return { code: "out_of_range", message: `Scores must be between 0 and ${targetScore}.` };
  }
  if (homeScore === awayScore) {
    return { code: "draw", message: "Foosball has no draws — one team must reach the target." };
  }
  if (Math.max(homeScore, awayScore) !== targetScore) {
    return { code: "no_winner", message: `The winning team must reach ${targetScore}.` };
  }
  return null;
}

export type Outcome = "win" | "loss";

export function winnerId(match: Match): string | null {
  if (!match.result) return null;
  return match.result.homeScore > match.result.awayScore ? match.homeTeamId : match.awayTeamId;
}

export function loserId(match: Match): string | null {
  if (!match.result) return null;
  return match.result.homeScore > match.result.awayScore ? match.awayTeamId : match.homeTeamId;
}

export function involves(match: Match, teamId: string): boolean {
  return match.homeTeamId === teamId || match.awayTeamId === teamId;
}

export function opponentOf(match: Match, teamId: string): string {
  return match.homeTeamId === teamId ? match.awayTeamId : match.homeTeamId;
}

/** Score from one team's perspective — the basis of every matrix cell. */
export function perspective(
  match: Match,
  teamId: string,
): { goalsFor: number; goalsAgainst: number; outcome: Outcome } | null {
  if (!match.result) return null;
  const isHome = match.homeTeamId === teamId;
  const goalsFor = isHome ? match.result.homeScore : match.result.awayScore;
  const goalsAgainst = isHome ? match.result.awayScore : match.result.homeScore;
  return { goalsFor, goalsAgainst, outcome: goalsFor > goalsAgainst ? "win" : "loss" };
}

/** Build a result from the "who won + loser goals" entry model. */
export function resultFromWinner(
  match: Pick<Match, "homeTeamId" | "awayTeamId">,
  winnerTeamId: string,
  loserGoals: number,
  targetScore: number,
): Omit<MatchResult, "playedAt"> {
  const homeWon = winnerTeamId === match.homeTeamId;
  return {
    homeScore: homeWon ? targetScore : loserGoals,
    awayScore: homeWon ? loserGoals : targetScore,
  };
}

export function sameResult(a: MatchResult | null, b: MatchResult | null): boolean {
  if (a === null || b === null) return a === b;
  return a.homeScore === b.homeScore && a.awayScore === b.awayScore;
}
