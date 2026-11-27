import type { AuditEvent, TournamentSnapshot } from "@/domain";
import { AppError } from "../errors";
import type {
  NewTournament,
  ResultChange,
  StatusChange,
  TournamentRepository,
} from "./tournament-repository";

type Row = { snapshot: TournamentSnapshot; pinHash: string; audit: AuditEvent[] };

/**
 * Zero-config storage for local development, tests and the demo when no
 * database is configured. State lives in process memory (kept on globalThis
 * so it survives hot reloads) and is seeded on first use.
 */
export class MemoryTournamentRepository implements TournamentRepository {
  private rows = new Map<string, Row>();

  constructor(seed: NewTournament[] = []) {
    for (const t of seed) this.insert(t);
  }

  async list() {
    return [...this.rows.values()].map((r) => structuredClone(r.snapshot));
  }

  async findBySlug(slug: string) {
    const row = this.rows.get(slug);
    return row ? structuredClone(row.snapshot) : null;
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
    this.insert(input);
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
    return structuredClone(row.snapshot);
  }

  async changeStatus(change: StatusChange) {
    const row = this.require(change.slug);
    if (row.snapshot.tournament.version !== change.expectedVersion) {
      throw new AppError("conflict", "The tournament was just updated by someone else.");
    }
    row.snapshot.tournament.status = change.status;
    row.snapshot.tournament.version += 1;
    row.audit.push(change.audit);
    return structuredClone(row.snapshot);
  }

  async history(slug: string) {
    const row = this.require(slug);
    return structuredClone([...row.audit].reverse());
  }

  private insert({ tournament, teams, matches, pinHash, audit = [] }: NewTournament) {
    this.rows.set(tournament.slug, {
      snapshot: structuredClone({ tournament, teams, matches }),
      pinHash,
      audit: structuredClone(audit),
    });
  }

  private require(slug: string) {
    const row = this.rows.get(slug);
    if (!row) throw new AppError("not_found", "Tournament not found.");
    return row;
  }
}
