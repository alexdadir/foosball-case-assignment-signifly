/**
 * Core domain types. Framework-free on purpose: these are shared by the
 * server (use-cases, repositories), the API contract and the UI.
 */

export type TournamentStatus = "active" | "finished";

export type TournamentFormat = {
  /** First team to reach this score wins. Foosball default is 10. */
  targetScore: number;
  /** 1 = single round-robin, 2 = double round-robin (home & away). */
  legs: 1 | 2;
  pointsForWin: number;
};

export const TEAM_COLORS = [
  "green",
  "yellow",
  "orange",
  "coral",
  "pink",
  "lavender",
  "sky",
  "mint",
] as const;
export type TeamColor = (typeof TEAM_COLORS)[number];

export type Team = {
  id: string;
  name: string;
  /** 2–3 letter monogram used in tight spaces (matrix headers, TV). */
  shortName: string;
  color: TeamColor;
  /** 1 (singles) or 2 (doubles) player names. */
  members: string[];
  /** Original order — used as the final, stable tiebreaker. */
  seed: number;
};

export type MatchResult = {
  homeScore: number;
  awayScore: number;
  /** ISO timestamp of when the result was recorded. */
  playedAt: string;
};

export type Match = {
  id: string;
  homeTeamId: string;
  awayTeamId: string;
  leg: 1 | 2;
  round: number;
  /** Global play order — drives "Next up". */
  order: number;
  result: MatchResult | null;
  /** Optimistic-concurrency token, bumped on every change. */
  version: number;
  /** Number of times the result has been corrected after first entry. */
  editCount: number;
};

export type Tournament = {
  id: string;
  slug: string;
  name: string;
  status: TournamentStatus;
  format: TournamentFormat;
  createdAt: string;
  /** Bumped on every change; realtime events carry it so clients know they are stale. */
  version: number;
};

/** The single read model every view is derived from. */
export type TournamentSnapshot = {
  tournament: Tournament;
  teams: Team[];
  matches: Match[];
};

export type AuditEventType = "recorded" | "corrected" | "cleared" | "renamed" | "finished" | "reopened";

export type AuditEvent = {
  id: string;
  tournamentId: string;
  matchId: string | null;
  type: AuditEventType;
  before: MatchResult | null;
  after: MatchResult | null;
  /** Why a score changed. For "renamed": the old and new team name ("Alex & Signe → Pixel Pushers"). */
  reason: string | null;
  /**
   * The name the person signed the change with. Required for every score
   * change; not authenticated — the deterrent is that it's public.
   */
  actor: string | null;
  /** Coarse device label derived from the user agent, e.g. "iPhone · Safari". */
  device: string | null;
  at: string;
};

export type TournamentSummary = {
  slug: string;
  name: string;
  status: TournamentStatus;
  teamCount: number;
  played: number;
  total: number;
  leader: Pick<Team, "name" | "shortName" | "color"> | null;
  updatedAt: string;
};
