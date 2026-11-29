import { involves, perspective, type Outcome } from "./result";
import type { Match, Team, TournamentFormat } from "./types";

export type TiebreakReason = "head_to_head" | "goal_difference" | "goals_for";

export type StandingRow = {
  team: Team;
  rank: number;
  /** True when this rank is shared with another team ("=2"). */
  sharedRank: boolean;
  played: number;
  won: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  /** Up to the last 5 outcomes, oldest first. */
  form: Outcome[];
  /** Set when this team is level on points with the next team but ranked above it. */
  tiebreak: { over: string; reason: TiebreakReason } | null;
  /** Set when this team is level on points with the previous team but ranked below it. */
  tiebreakBehind: { under: string; reason: TiebreakReason } | null;
};

type Stats = Omit<StandingRow, "rank" | "sharedRank" | "tiebreak" | "tiebreakBehind">;

export const TIEBREAK_ORDER = [
  "Points",
  "Head-to-head points",
  "Goal difference",
  "Goals scored",
] as const;

/**
 * Standings are always derived — never stored — so the leaderboard can never
 * disagree with the results it is built from.
 *
 * Ranking: points → head-to-head points (among the tied teams) → goal
 * difference → goals scored. Teams level on all four share a rank.
 */
export function computeStandings(
  teams: Team[],
  matches: Match[],
  format: Pick<TournamentFormat, "pointsForWin">,
): StandingRow[] {
  const played = matches.filter((m) => m.result !== null);
  const stats = new Map<string, Stats>(teams.map((team) => [team.id, emptyStats(team)]));

  const chronological = [...played].sort(byPlayedAt);
  for (const match of chronological) {
    for (const teamId of [match.homeTeamId, match.awayTeamId]) {
      const row = stats.get(teamId);
      const view = perspective(match, teamId);
      if (!row || !view) continue;
      row.played += 1;
      row.goalsFor += view.goalsFor;
      row.goalsAgainst += view.goalsAgainst;
      if (view.outcome === "win") {
        row.won += 1;
        row.points += format.pointsForWin;
      } else {
        row.lost += 1;
      }
      row.form = [...row.form, view.outcome].slice(-5);
    }
  }
  for (const row of stats.values()) row.goalDifference = row.goalsFor - row.goalsAgainst;

  // Group by points, then resolve each group with head-to-head + goal metrics.
  const byPoints = new Map<number, Stats[]>();
  for (const row of stats.values()) {
    byPoints.set(row.points, [...(byPoints.get(row.points) ?? []), row]);
  }

  type Keyed = Stats & { keys: [number, number, number, number] };
  const ordered: Keyed[] = [];
  for (const points of [...byPoints.keys()].sort((a, b) => b - a)) {
    const group = byPoints.get(points)!;
    const ids = new Set(group.map((r) => r.team.id));
    const h2h = headToHeadPoints(played, ids, format.pointsForWin);
    const keyed = group.map<Keyed>((row) => ({
      ...row,
      keys: [row.points, h2h.get(row.team.id) ?? 0, row.goalDifference, row.goalsFor],
    }));
    keyed.sort((a, b) => compareKeys(b.keys, a.keys) || a.team.seed - b.team.seed);
    ordered.push(...keyed);
  }

  return ordered.map(({ keys, ...row }, index) => {
    const prev = ordered[index - 1];
    const next = ordered[index + 1];
    const tiedWithPrev = prev !== undefined && compareKeys(prev.keys, keys) === 0;
    const tiedWithNext = next !== undefined && compareKeys(next.keys, keys) === 0;
    const firstOfGroup = ordered.findIndex((r) => compareKeys(r.keys, keys) === 0);

    let tiebreak: StandingRow["tiebreak"] = null;
    if (next && next.keys[0] === keys[0] && !tiedWithNext) {
      tiebreak = { over: next.team.id, reason: firstDifference(keys, next.keys) };
    }

    let tiebreakBehind: StandingRow["tiebreakBehind"] = null;
    if (prev && prev.keys[0] === keys[0] && !tiedWithPrev) {
      tiebreakBehind = { under: prev.team.id, reason: firstDifference(prev.keys, keys) };
    }

    return {
      ...row,
      rank: tiedWithPrev ? firstOfGroup + 1 : index + 1,
      sharedRank: tiedWithPrev || tiedWithNext,
      tiebreak,
      tiebreakBehind,
    };
  });
}

/**
 * Standings as they were before the most recent result — used to show
 * rank movement arrows ("▲1 since the last match").
 */
export function rankMovement(
  teams: Team[],
  matches: Match[],
  format: Pick<TournamentFormat, "pointsForWin">,
): Map<string, number> {
  const played = matches.filter((m) => m.result).sort(byPlayedAt);
  const movement = new Map<string, number>();
  const latest = played.at(-1);
  if (!latest || played.length < 2) return movement;

  const before = computeStandings(
    teams,
    matches.filter((m) => m.id !== latest.id),
    format,
  );
  const after = computeStandings(teams, matches, format);
  const previousRank = new Map(before.map((r) => [r.team.id, r.rank]));
  for (const row of after) {
    const delta = (previousRank.get(row.team.id) ?? row.rank) - row.rank;
    if (delta !== 0) movement.set(row.team.id, delta);
  }
  return movement;
}

function emptyStats(team: Team): Stats {
  return {
    team,
    played: 0,
    won: 0,
    lost: 0,
    goalsFor: 0,
    goalsAgainst: 0,
    goalDifference: 0,
    points: 0,
    form: [],
  };
}

function headToHeadPoints(played: Match[], ids: Set<string>, pointsForWin: number) {
  const points = new Map<string, number>();
  if (ids.size < 2) return points;
  for (const match of played) {
    if (!ids.has(match.homeTeamId) || !ids.has(match.awayTeamId)) continue;
    for (const teamId of ids) {
      if (!involves(match, teamId)) continue;
      if (perspective(match, teamId)?.outcome === "win") {
        points.set(teamId, (points.get(teamId) ?? 0) + pointsForWin);
      }
    }
  }
  return points;
}

function compareKeys(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function firstDifference(a: readonly number[], b: readonly number[]): TiebreakReason {
  if (a[1] !== b[1]) return "head_to_head";
  if (a[2] !== b[2]) return "goal_difference";
  return "goals_for";
}

function byPlayedAt(a: Match, b: Match): number {
  return (a.result?.playedAt ?? "").localeCompare(b.result?.playedAt ?? "") || a.order - b.order;
}
