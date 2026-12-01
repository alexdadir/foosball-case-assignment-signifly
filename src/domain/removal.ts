import { MIN_TEAMS } from "./registration";
import { involves, perspective, type Outcome } from "./result";
import { computeStandings, type StandingRow } from "./standings";
import type { Team, TournamentSnapshot } from "./types";

export type RemovalBlockedReason = "finished" | "registration" | "min_teams";

export type VoidedMatchSummary = {
  matchId: string;
  leg: 1 | 2;
  /** From the remaining opponent's perspective. */
  outcome: Outcome;
  goalsFor: number;
  goalsAgainst: number;
  pointsLost: number;
};

export type AffectedTeamImpact = {
  team: Team;
  pointsBefore: number;
  pointsAfter: number;
  /** Always <= 0: e.g. -3 (or -6 in double round-robin), or 0 when only losses are cleared. */
  pointsDelta: number;
  rankBefore: number;
  sharedRankBefore: boolean;
  rankAfter: number;
  sharedRankAfter: boolean;
  /** Positive = moved up (e.g. 3 -> 1 is +2), negative = dropped (1 -> 2 is -1). Null if nobody played before or after. */
  rankDelta: number | null;
  wonBefore: number;
  wonAfter: number;
  lostBefore: number;
  lostAfter: number;
  gdBefore: number;
  gdAfter: number;
  /** Played matches this team had against the removed team, in play order. */
  voidedMatches: VoidedMatchSummary[];
};

export type TeamRemovalImpact = {
  team: Team;
  teamStanding: StandingRow | null;
  canRemove: boolean;
  blockedReason: RemovalBlockedReason | null;
  remainingTeamCount: number;
  totalMatchesRemoved: number;
  playedMatchesRemoved: number;
  upcomingMatchesRemoved: number;
  remainingMatchesTotal: number;
  remainingMatchesPlayed: number;
  /** Total points deducted across all remaining teams. */
  totalPointsRemoved: number;
  /** Remaining teams that played at least one match against the removed team, most points lost first. */
  affectedTeams: AffectedTeamImpact[];
  /** Non-null when removing this team changes who sits at rank 1 (including clearing to no leader). */
  leaderChange: { before: Team[]; after: Team[] } | null;
  /** True when every remaining fixture is already played after removal. */
  completesAllMatches: boolean;
  /** True when there were played matches before, and 0 played matches remain afterwards. */
  clearsAllResults: boolean;
};

/**
 * Pure before/after impact calculation for removing a team from a tournament.
 * Uses the exact same `computeStandings` function as the live table so the
 * confirmation preview can never disagree with the resulting standings.
 */
export function previewTeamRemoval(snapshot: TournamentSnapshot, teamId: string): TeamRemovalImpact | null {
  const { tournament, teams, matches } = snapshot;
  const team = teams.find((t) => t.id === teamId);
  if (!team) return null;

  const blockedReason: RemovalBlockedReason | null =
    tournament.status === "finished"
      ? "finished"
      : tournament.status === "registration"
        ? "registration"
        : teams.length <= MIN_TEAMS
          ? "min_teams"
          : null;

  const remainingTeams = teams.filter((t) => t.id !== teamId);
  const teamMatches = matches.filter((m) => involves(m, teamId));
  const remainingMatches = matches.filter((m) => !involves(m, teamId));
  const playedRemoved = teamMatches.filter((m) => m.result !== null).sort((a, b) => a.order - b.order);
  const upcomingRemoved = teamMatches.filter((m) => m.result === null);
  const remainingMatchesPlayed = remainingMatches.filter((m) => m.result !== null).length;

  const standingsBefore = computeStandings(teams, matches, tournament.format);
  const standingsAfter = computeStandings(remainingTeams, remainingMatches, tournament.format);
  const beforeById = new Map(standingsBefore.map((row) => [row.team.id, row]));
  const afterById = new Map(standingsAfter.map((row) => [row.team.id, row]));

  const hadPlayedBefore = matches.some((m) => m.result !== null);
  const hasPlayedAfter = remainingMatchesPlayed > 0;

  const affectedTeams: AffectedTeamImpact[] = [];
  for (const opponent of remainingTeams) {
    const againstRemoved = playedRemoved.filter((m) => involves(m, opponent.id));
    if (againstRemoved.length === 0) continue;

    const beforeRow = beforeById.get(opponent.id)!;
    const afterRow = afterById.get(opponent.id)!;
    const voidedMatches: VoidedMatchSummary[] = againstRemoved.map((match) => {
      const view = perspective(match, opponent.id)!;
      return {
        matchId: match.id,
        leg: match.leg,
        outcome: view.outcome,
        goalsFor: view.goalsFor,
        goalsAgainst: view.goalsAgainst,
        pointsLost: view.outcome === "win" ? tournament.format.pointsForWin : 0,
      };
    });

    affectedTeams.push({
      team: opponent,
      pointsBefore: beforeRow.points,
      pointsAfter: afterRow.points,
      pointsDelta: afterRow.points - beforeRow.points,
      rankBefore: beforeRow.rank,
      sharedRankBefore: beforeRow.sharedRank,
      rankAfter: afterRow.rank,
      sharedRankAfter: afterRow.sharedRank,
      rankDelta: hadPlayedBefore && hasPlayedAfter ? beforeRow.rank - afterRow.rank : null,
      wonBefore: beforeRow.won,
      wonAfter: afterRow.won,
      lostBefore: beforeRow.lost,
      lostAfter: afterRow.lost,
      gdBefore: beforeRow.goalDifference,
      gdAfter: afterRow.goalDifference,
      voidedMatches,
    });
  }

  // Largest point drop first, then higher-ranked team first.
  affectedTeams.sort((a, b) => a.pointsDelta - b.pointsDelta || a.rankBefore - b.rankBefore || a.team.seed - b.team.seed);

  const totalPointsRemoved = affectedTeams.reduce((sum, row) => sum + Math.max(0, -row.pointsDelta), 0);

  const leadersBefore = hadPlayedBefore ? standingsBefore.filter((r) => r.rank === 1).map((r) => r.team) : [];
  const leadersAfter = hasPlayedAfter ? standingsAfter.filter((r) => r.rank === 1).map((r) => r.team) : [];
  const sameLeaders =
    leadersBefore.length === leadersAfter.length &&
    leadersBefore.every((leader, idx) => leader.id === leadersAfter[idx]?.id);

  return {
    team,
    teamStanding: beforeById.get(teamId) ?? null,
    canRemove: blockedReason === null,
    blockedReason,
    remainingTeamCount: remainingTeams.length,
    totalMatchesRemoved: teamMatches.length,
    playedMatchesRemoved: playedRemoved.length,
    upcomingMatchesRemoved: upcomingRemoved.length,
    remainingMatchesTotal: remainingMatches.length,
    remainingMatchesPlayed,
    totalPointsRemoved,
    affectedTeams,
    leaderChange: !sameLeaders ? { before: leadersBefore, after: leadersAfter } : null,
    completesAllMatches: remainingMatches.length > 0 && remainingMatchesPlayed === remainingMatches.length,
    clearsAllResults: hadPlayedBefore && !hasPlayedAfter,
  };
}

/**
 * Formats the `"removed"` audit `reason` field so raw database rows stay
 * readable while `parseRemovalAudit` can split title and detail cleanly.
 */
export function formatRemovalAudit(
  teamName: string,
  impact: Pick<TeamRemovalImpact, "playedMatchesRemoved" | "totalPointsRemoved">,
  reason?: string,
): string {
  const summary =
    impact.playedMatchesRemoved === 0
      ? "No scores affected"
      : impact.totalPointsRemoved > 0
        ? `${impact.playedMatchesRemoved} ${impact.playedMatchesRemoved === 1 ? "result" : "results"} voided (${impact.totalPointsRemoved} pts removed)`
        : `${impact.playedMatchesRemoved} ${impact.playedMatchesRemoved === 1 ? "result" : "results"} voided (0 pts lost)`;

  const note = reason?.trim();
  const parts = [teamName, summary, note ? `“${note}”` : null].filter(Boolean);
  return parts.join(" · ");
}

export function parseRemovalAudit(raw: string | null): { teamName: string; detail: string | null } {
  if (!raw) return { teamName: "", detail: null };
  const sep = raw.indexOf(" · ");
  if (sep === -1) return { teamName: raw, detail: null };
  return {
    teamName: raw.slice(0, sep),
    detail: raw.slice(sep + 3) || null,
  };
}
