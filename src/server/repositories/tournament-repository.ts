import type {
  AuditEvent,
  MatchResult,
  Team,
  Match,
  Player,
  Registration,
  Tournament,
  TournamentSnapshot,
  TournamentStatus,
} from "@/domain";

export type NewTournament = {
  tournament: Tournament;
  pinHash: string;
  teams: Team[];
  matches: Match[];
  /** Players already on the list for a random draw. */
  players?: Player[];
  audit?: AuditEvent[];
};

export type ResultChange = {
  slug: string;
  matchId: string;
  /** The match version the editor saw. A mismatch means someone else changed it. */
  expectedVersion: number;
  result: MatchResult | null;
  audit: AuditEvent;
  /**
   * The tournament's status moves in the same write: finished when this was
   * the last unplayed fixture, back to active when that score is taken back.
   */
  statusChange?: { status: Extract<TournamentStatus, "active" | "finished">; audit: AuditEvent };
};

export type TeamRename = {
  slug: string;
  teamId: string;
  name: string;
  shortName: string;
  audit: AuditEvent;
};

export type StatusChange = {
  slug: string;
  status: TournamentStatus;
  expectedVersion: number;
  audit: AuditEvent;
};

/**
 * Roster changes during sign-ups. Each is guarded by the tournament version
 * the use-case validated against, so two people taking the last spot at the
 * same moment can't both get it: the second one is re-checked from scratch.
 */
export type TeamAddition = {
  slug: string;
  expectedVersion: number;
  team: Team;
  audit: AuditEvent;
  /** When the scorekeeper adds a team past the last spot, the spots grow with it. */
  registration?: Registration;
  /**
   * Joining mid-tournament: the newcomer's fixtures to insert, and the new
   * play order of matches already there. Results are never touched.
   */
  fixtures?: { added: Match[]; reordered: Array<Pick<Match, "id" | "order">> };
};
export type TeamUpdate = { slug: string; expectedVersion: number; team: Team; audit: AuditEvent };
/** Removes a team, deletes its fixtures, and compacts remaining match `order` numbers (`1..N`). */
export type TeamRemoval = { slug: string; expectedVersion: number; teamId: string; audit: AuditEvent };
export type TournamentDeletion = { slug: string; expectedVersion: number };
export type RegistrationUpdate = { slug: string; expectedVersion: number; registration: Registration };

/** Into play: the fixtures are drawn from the teams that are in. */
export type PhaseChange = {
  slug: string;
  expectedVersion: number;
  status: Extract<TournamentStatus, "registration" | "active">;
  registration: Registration | null;
  /** Replaces every match: the drawn fixtures when starting, none when going back to sign-ups. */
  matches: Match[];
  audit: AuditEvent;
};

/** Players join the list for a random draw: one, or several typed in by the scorekeeper. One audit event each. */
export type PlayerAddition = {
  slug: string;
  expectedVersion: number;
  players: Player[];
  audit: AuditEvent[];
  /** When the scorekeeper adds players past the last spot, the spots grow with them. */
  registration?: Registration;
};
export type PlayerRemoval = { slug: string; expectedVersion: number; playerId: string; audit: AuditEvent };

/**
 * The draw: in one write, the players become teams, the fixtures are drawn,
 * the list is cleared, sign-ups close and the tournament starts.
 */
export type TeamDraw = {
  slug: string;
  expectedVersion: number;
  teams: Team[];
  matches: Match[];
  audit: AuditEvent;
};

/**
 * Storage port. The use-cases only talk to this interface, so storage can be
 * swapped (in-memory for local/zero-config, Postgres in production, or an
 * HTTP client to another backend) without touching business rules.
 *
 * Implementations must apply each change atomically: update the row, bump
 * versions, append the audit event — or do nothing and throw a conflict.
 */
export interface TournamentRepository {
  list(): Promise<TournamentSnapshot[]>;
  findBySlug(slug: string): Promise<TournamentSnapshot | null>;
  slugExists(slug: string): Promise<boolean>;
  getPinHash(slug: string): Promise<string | null>;
  create(input: NewTournament): Promise<TournamentSnapshot>;
  /** Throws `AppError("conflict")` when `expectedVersion` is stale. */
  changeResult(change: ResultChange): Promise<TournamentSnapshot>;
  /** Throws `AppError("conflict")` when `expectedVersion` is stale. */
  changeStatus(change: StatusChange): Promise<TournamentSnapshot>;
  renameTeam(change: TeamRename): Promise<TournamentSnapshot>;
  /** Throws `AppError("conflict")` when `expectedVersion` is stale. */
  addTeam(change: TeamAddition): Promise<TournamentSnapshot>;
  /** Throws `AppError("conflict")` when `expectedVersion` is stale. */
  updateTeam(change: TeamUpdate): Promise<TournamentSnapshot>;
  /** Throws `AppError("conflict")` when `expectedVersion` is stale. */
  removeTeam(change: TeamRemoval): Promise<TournamentSnapshot>;
  /** Permanently deletes a tournament (and cascades its teams, matches & history). Throws `conflict` if stale. */
  delete(change: TournamentDeletion): Promise<void>;
  /** Throws `AppError("conflict")` when `expectedVersion` is stale. */
  updateRegistration(change: RegistrationUpdate): Promise<TournamentSnapshot>;
  /** Throws `AppError("conflict")` when `expectedVersion` is stale. */
  changePhase(change: PhaseChange): Promise<TournamentSnapshot>;
  /** Throws `AppError("conflict")` when `expectedVersion` is stale. */
  addPlayers(change: PlayerAddition): Promise<TournamentSnapshot>;
  /** Throws `AppError("conflict")` when `expectedVersion` is stale. */
  removePlayer(change: PlayerRemoval): Promise<TournamentSnapshot>;
  /** Throws `AppError("conflict")` when `expectedVersion` is stale. */
  drawTeams(change: TeamDraw): Promise<TournamentSnapshot>;
  history(slug: string): Promise<AuditEvent[]>;
}
