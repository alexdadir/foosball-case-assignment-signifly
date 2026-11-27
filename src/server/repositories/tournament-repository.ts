import type {
  AuditEvent,
  MatchResult,
  Team,
  Match,
  Tournament,
  TournamentSnapshot,
  TournamentStatus,
} from "@/domain";

export type NewTournament = {
  tournament: Tournament;
  pinHash: string;
  teams: Team[];
  matches: Match[];
  audit?: AuditEvent[];
};

export type ResultChange = {
  slug: string;
  matchId: string;
  /** The match version the editor saw. A mismatch means someone else changed it. */
  expectedVersion: number;
  result: MatchResult | null;
  audit: AuditEvent;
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
  history(slug: string): Promise<AuditEvent[]>;
}
