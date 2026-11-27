import type { StandingRow } from "./standings";
import type { Match, TournamentFormat } from "./types";

export function nextMatch(matches: Match[]): Match | null {
  return [...matches].filter((m) => !m.result).sort((a, b) => a.order - b.order)[0] ?? null;
}

export function upcomingMatches(matches: Match[]): Match[] {
  return matches.filter((m) => !m.result).sort((a, b) => a.order - b.order);
}

/** Most recent first. */
export function playedMatches(matches: Match[]): Match[] {
  return matches
    .filter((m) => m.result)
    .sort((a, b) => b.result!.playedAt.localeCompare(a.result!.playedAt) || b.order - a.order);
}

export function latestResult(matches: Match[]): Match | null {
  return playedMatches(matches)[0] ?? null;
}

export function progress(matches: Match[]) {
  const played = matches.filter((m) => m.result).length;
  return { played, total: matches.length, ratio: matches.length ? played / matches.length : 0 };
}

/** Upcoming matches for one team, in play order, with how many matches are ahead of each. */
export function teamQueue(matches: Match[], teamId: string): Array<{ match: Match; ahead: number }> {
  return upcomingMatches(matches)
    .map((match, ahead) => ({ match, ahead }))
    .filter(({ match }) => match.homeTeamId === teamId || match.awayTeamId === teamId);
}

/**
 * True when the leader can no longer be caught on points, even if every
 * other team wins all of its remaining matches.
 */
export function hasClinched(
  standings: StandingRow[],
  matches: Match[],
  format: Pick<TournamentFormat, "pointsForWin">,
): boolean {
  const [leader, ...rest] = standings;
  if (!leader || rest.length === 0 || leader.played === 0) return false;
  const remaining = new Map<string, number>();
  for (const m of matches) {
    if (m.result) continue;
    remaining.set(m.homeTeamId, (remaining.get(m.homeTeamId) ?? 0) + 1);
    remaining.set(m.awayTeamId, (remaining.get(m.awayTeamId) ?? 0) + 1);
  }
  return rest.every(
    (row) => row.points + (remaining.get(row.team.id) ?? 0) * format.pointsForWin < leader.points,
  );
}
