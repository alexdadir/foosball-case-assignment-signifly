import {
  involves,
  resultInsight,
  sameResult,
  type Match,
  type MatchResult,
  type ResultInsight,
  type Team,
  type TournamentSnapshot,
} from "@/domain";
import { celebrationCopy, type CelebrationCopy } from "./celebration-copy";

/**
 * The moment after you report your own match: confetti and a "great job"
 * when you won, a pat on the back when you didn't.
 */
export type Celebration = {
  /** Unique per saved result, so every new report replays the moment. */
  id: string;
  matchId: string;
  /** The match version this is about. Any later change (an undo, an edit) retires it. */
  version: number;
  result: MatchResult;
  team: Team;
  opponent: Team;
  /** Who the team plays next, if anyone. */
  nextOpponent: Team | null;
  insight: ResultInsight;
  copy: CelebrationCopy;
};

export type Report = {
  /** The match as it was before saving. */
  match: Match;
  /** The name the report was signed with. */
  actor: string;
  /** The team of the player picked on this device, if any. */
  myTeamId: string | null;
};

/**
 * Builds the celebration for a report that just saved, from the server's
 * snapshot. `null` when there is nothing to celebrate: a correction (the
 * moment belongs to the first report), or a reporter who didn't play in the
 * match — spectators and the scorekeeper get the usual toast.
 */
export function buildCelebration(snapshot: TournamentSnapshot, report: Report): Celebration | null {
  if (report.match.result) return null;

  const match = snapshot.matches.find((m) => m.id === report.match.id);
  if (!match?.result) return null;

  const team = reportingTeam(match, snapshot.teams, report.actor, report.myTeamId);
  const insight = team ? resultInsight(snapshot, match.id, team.id) : null;
  if (!team || !insight) return null;

  const byId = new Map(snapshot.teams.map((t) => [t.id, t]));
  const opponent = byId.get(insight.opponentId)!;
  const nextOpponent = insight.next ? (byId.get(insight.next.opponentId) ?? null) : null;
  const id = `${match.id}:${match.version}`;

  return {
    id,
    matchId: match.id,
    version: match.version,
    result: match.result,
    team,
    opponent,
    nextOpponent,
    insight,
    copy: celebrationCopy(insight, {
      teamName: team.name,
      opponentName: opponent.name,
      nextOpponentName: nextOpponent?.name ?? null,
      matchOrder: match.order,
      targetScore: snapshot.tournament.format.targetScore,
      seed: id,
    }),
  };
}

/**
 * Which side of the match the reporter is on: the team whose roster has the
 * name they signed with, otherwise the player picked on this device.
 */
export function reportingTeam(match: Match, teams: Team[], actor: string, myTeamId: string | null): Team | null {
  const sides = teams.filter((t) => involves(match, t.id));
  const signed = normalize(actor);
  return (
    sides.find((t) => t.members.some((member) => normalize(member) === signed)) ??
    sides.find((t) => t.id === myTeamId) ??
    null
  );
}

/** True while the match still shows exactly the result being celebrated. */
export function isCurrent(celebration: Celebration, matches: Match[]): boolean {
  const live = matches.find((m) => m.id === celebration.matchId);
  // Both checks matter: an optimistic undo swaps the result before the version moves.
  return Boolean(live && live.version === celebration.version && sameResult(live.result, celebration.result));
}

const normalize = (name: string) => name.trim().toLowerCase();
