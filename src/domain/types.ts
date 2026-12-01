/**
 * Core domain types. Framework-free on purpose: these are shared by the
 * server (use-cases, repositories), the API contract and the UI.
 */

/**
 * - `registration`: teams are signing up; no fixtures yet.
 * - `active`: fixtures drawn, scores can be entered. Teams can still join
 *   while sign-ups are open; their fixtures are woven into the queue.
 * - `finished`: results locked.
 */
export type TournamentStatus = "registration" | "active" | "finished";

/**
 * Who signs up through the link:
 * - `teams`: each team registers itself, players and name.
 * - `players`: everyone signs up on their own, and the scorekeeper draws
 *   random teams of two from the list when it's time to start.
 */
export type SignUpEntry = "teams" | "players";

/** Self-service sign-ups: teams (or single players, for a random draw) register through a shared link. */
export type Registration = {
  /** When sign-ups close on their own (ISO). `null`: open until the scorekeeper closes them or the tournament finishes. */
  closesAt: string | null;
  /** How many teams can join (2–8). With `entry: "players"`, two players per team. */
  maxTeams: number;
  entry: SignUpEntry;
};

/** Someone who signed up on their own and waits for the draw to put them on a team. */
export type Player = {
  id: string;
  name: string;
  /** Sign-up order. */
  seed: number;
};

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
  /** Sign-up settings; `null` when the scorekeeper entered every team up front and never opened sign-ups. */
  registration: Registration | null;
  createdAt: string;
  /** Bumped on every change; realtime events carry it so clients know they are stale. */
  version: number;
};

/** The single read model every view is derived from. */
export type TournamentSnapshot = {
  tournament: Tournament;
  teams: Team[];
  matches: Match[];
  /** Players waiting for the random draw. Always empty outside `entry: "players"` sign-ups. */
  players: Player[];
};

export type AuditEventType =
  | "recorded"
  | "corrected"
  | "cleared"
  | "renamed"
  | "finished"
  | "reopened"
  | "removed"
  // Sign-ups: a team joined, changed its entry or left; fixtures drawn; back to sign-ups (older tournaments only).
  | "registered"
  | "updated"
  | "withdrawn"
  | "started"
  | "opened"
  // Random-draw sign-ups: a player joined or left the list; the teams were drawn and play started.
  | "joined"
  | "left"
  | "drawn";

/** Events about one team, where `reason` holds the team's name as it read at the time. */
export const TEAM_EVENTS: ReadonlySet<AuditEventType> = new Set([
  "renamed",
  "removed",
  "registered",
  "updated",
  "withdrawn",
  // Not about one team, but `reason` is likewise a label, never a quote: the player's name, or the draw's summary.
  "joined",
  "left",
  "drawn",
]);

export type AuditEvent = {
  id: string;
  tournamentId: string;
  matchId: string | null;
  type: AuditEventType;
  before: MatchResult | null;
  after: MatchResult | null;
  /**
   * Why a score changed. For team events (see `TEAM_EVENTS`): the team's name,
   * or the old and new name when it changed ("Alex & Signe → Pixel Pushers").
   */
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
  registration: Registration | null;
  /** Players waiting for the draw (random-draw sign-ups). */
  playerCount: number;
  updatedAt: string;
};
