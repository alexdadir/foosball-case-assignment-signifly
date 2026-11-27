import type { Match, MatchResult, Team } from "@/domain";

type Score = Pick<MatchResult, "homeScore" | "awayScore">;

/** "Pixel Pushers won 10–7" — a score in words, winner first, so swapped teams are obvious. */
export function scoreInWords(match: Match, score: Score, teamsById: Map<string, Team>) {
  const homeWon = score.homeScore > score.awayScore;
  const winner = teamsById.get(homeWon ? match.homeTeamId : match.awayTeamId);
  const high = Math.max(score.homeScore, score.awayScore);
  const low = Math.min(score.homeScore, score.awayScore);
  return `${winner?.name ?? "?"} won ${high}–${low}`;
}
