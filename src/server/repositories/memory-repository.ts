import type { AuditEvent, TournamentSnapshot } from "@/domain";
import { AppError } from "../errors";
import type {
  NewTournament,
  PhaseChange,
  PlayerAddition,
  PlayerRemoval,
  RegistrationUpdate,
  ResultChange,
  StatusChange,
  TeamAddition,
  TeamDraw,
  TeamRemoval,
  TeamRename,
  TeamUpdate,
  TournamentDeletion,
  TournamentRepository,
} from "./tournament-repository";

type Row = { snapshot: TournamentSnapshot; pinHash: string; audit: AuditEvent[] };

/** The data behind the in-memory repository: plain values, so it can outlive the code that wraps it. */
export type MemoryStore = Map<string, Row>;

export function seedMemoryStore(seed: NewTournament[]): MemoryStore {
  return new Map(seed.map((t) => [t.tournament.slug, toRow(t)]));
}

/**
 * Zero-config storage for local development, tests and the demo when no
 * database is configured. State lives in process memory. The store is passed
 * in, so the composition root can keep it across hot reloads while this
 * class (and the rules around it) always run the current code.
 */
export class MemoryTournamentRepository implements TournamentRepository {
  constructor(private readonly rows: MemoryStore = new Map()) {}

  async list() {
    return [...this.rows.keys()].map((slug) => structuredClone(this.require(slug).snapshot));
  }

  async findBySlug(slug: string) {
    return this.rows.has(slug) ? structuredClone(this.require(slug).snapshot) : null;
  }

  async slugExists(slug: string) {
    return this.rows.has(slug);
  }

  async getPinHash(slug: string) {
    return this.rows.get(slug)?.pinHash ?? null;
  }

  async create(input: NewTournament) {
    if (this.rows.has(input.tournament.slug)) {
      throw new AppError("conflict", "A tournament with that address already exists.");
    }
    this.rows.set(input.tournament.slug, toRow(input));
    return structuredClone(this.rows.get(input.tournament.slug)!.snapshot);
  }

  async changeResult(change: ResultChange) {
    const row = this.require(change.slug);
    const match = row.snapshot.matches.find((m) => m.id === change.matchId);
    if (!match) throw new AppError("not_found", "Match not found.");
    if (match.version !== change.expectedVersion) {
      throw new AppError("conflict", "This match was just updated by someone else.");
    }
    match.result = change.result;
    match.version += 1;
    if (change.audit.type === "corrected" || change.audit.type === "cleared") match.editCount += 1;
    row.snapshot.tournament.version += 1;
    row.audit.push(change.audit);
    if (change.statusChange) {
      row.snapshot.tournament.status = change.statusChange.status;
      row.audit.push(change.statusChange.audit);
    }
    return structuredClone(row.snapshot);
  }

  async changeStatus(change: StatusChange) {
    const row = this.requireVersion(change.slug, change.expectedVersion);
    row.snapshot.tournament.status = change.status;
    return this.commit(row, change.audit);
  }

  async renameTeam(change: TeamRename) {
    const row = this.require(change.slug);
    const team = row.snapshot.teams.find((t) => t.id === change.teamId);
    if (!team) throw new AppError("not_found", "Team not found.");
    team.name = change.name;
    team.shortName = change.shortName;
    row.snapshot.tournament.version += 1;
    row.audit.push(change.audit);
    return structuredClone(row.snapshot);
  }

  async addTeam(change: TeamAddition) {
    const row = this.requireVersion(change.slug, change.expectedVersion);
    row.snapshot.teams.push(structuredClone(change.team));
    if (change.registration) row.snapshot.tournament.registration = structuredClone(change.registration);
    if (change.fixtures) {
      const order = new Map(change.fixtures.reordered.map((m) => [m.id, m.order]));
      row.snapshot.matches = [
        ...row.snapshot.matches.map((m) => ({ ...m, order: order.get(m.id) ?? m.order })),
        ...structuredClone(change.fixtures.added),
      ].sort((a, b) => a.order - b.order);
    }
    return this.commit(row, change.audit);
  }

  async updateTeam(change: TeamUpdate) {
    const row = this.requireVersion(change.slug, change.expectedVersion);
    const index = row.snapshot.teams.findIndex((t) => t.id === change.team.id);
    if (index === -1) throw new AppError("not_found", "Team not found.");
    row.snapshot.teams[index] = structuredClone(change.team);
    return this.commit(row, change.audit);
  }

  async removeTeam(change: TeamRemoval) {
    const row = this.requireVersion(change.slug, change.expectedVersion);
    const before = row.snapshot.teams.length;
    row.snapshot.teams = row.snapshot.teams.filter((t) => t.id !== change.teamId);
    if (row.snapshot.teams.length === before) throw new AppError("not_found", "Team not found.");
    row.snapshot.matches = row.snapshot.matches
      .filter((m) => m.homeTeamId !== change.teamId && m.awayTeamId !== change.teamId)
      .sort((a, b) => a.order - b.order)
      .map((m, i) => ({ ...m, order: i + 1 }));
    return this.commit(row, change.audit);
  }

  async delete(change: TournamentDeletion) {
    this.requireVersion(change.slug, change.expectedVersion);
    this.rows.delete(change.slug);
  }

  async updateRegistration(change: RegistrationUpdate) {
    const row = this.requireVersion(change.slug, change.expectedVersion);
    row.snapshot.tournament.registration = structuredClone(change.registration);
    return this.commit(row);
  }

  async changePhase(change: PhaseChange) {
    const row = this.requireVersion(change.slug, change.expectedVersion);
    row.snapshot.tournament.status = change.status;
    row.snapshot.tournament.registration = structuredClone(change.registration);
    row.snapshot.matches = structuredClone(change.matches);
    return this.commit(row, change.audit);
  }

  async addPlayers(change: PlayerAddition) {
    const row = this.requireVersion(change.slug, change.expectedVersion);
    row.snapshot.players.push(...structuredClone(change.players));
    if (change.registration) row.snapshot.tournament.registration = structuredClone(change.registration);
    row.audit.push(...structuredClone(change.audit));
    return this.commit(row);
  }

  async removePlayer(change: PlayerRemoval) {
    const row = this.requireVersion(change.slug, change.expectedVersion);
    const before = row.snapshot.players.length;
    row.snapshot.players = row.snapshot.players.filter((p) => p.id !== change.playerId);
    if (row.snapshot.players.length === before) throw new AppError("not_found", "That player isn't signed up (any more).");
    return this.commit(row, change.audit);
  }

  async drawTeams(change: TeamDraw) {
    const row = this.requireVersion(change.slug, change.expectedVersion);
    row.snapshot.tournament.status = "active";
    row.snapshot.tournament.registration = null;
    row.snapshot.teams = structuredClone(change.teams);
    row.snapshot.matches = structuredClone(change.matches);
    row.snapshot.players = [];
    return this.commit(row, change.audit);
  }

  async history(slug: string) {
    const row = this.require(slug);
    return structuredClone([...row.audit].reverse());
  }

  private require(slug: string) {
    const row = this.rows.get(slug);
    if (!row) throw new AppError("not_found", "Tournament not found.");
    // A store kept across a hot reload may predate the draw list.
    row.snapshot.players ??= [];
    return row;
  }

  private requireVersion(slug: string, expectedVersion: number) {
    const row = this.require(slug);
    if (row.snapshot.tournament.version !== expectedVersion) {
      throw new AppError("conflict", "The tournament was just updated by someone else.");
    }
    return row;
  }

  private commit(row: Row, audit?: AuditEvent) {
    row.snapshot.tournament.version += 1;
    if (audit) row.audit.push(audit);
    return structuredClone(row.snapshot);
  }
}

function toRow({ tournament, teams, matches, players = [], pinHash, audit = [] }: NewTournament): Row {
  return { snapshot: structuredClone({ tournament, teams, matches, players }), pinHash, audit: structuredClone(audit) };
}
