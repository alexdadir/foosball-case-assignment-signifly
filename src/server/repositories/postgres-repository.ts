import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type { AuditEvent, Match, MatchResult, Team, TeamColor, Tournament, TournamentSnapshot } from "@/domain";
import * as schema from "../db/schema";
import { AppError } from "../errors";
import type {
  NewTournament,
  ResultChange,
  StatusChange,
  TeamRename,
  TournamentRepository,
} from "./tournament-repository";

type Db = PostgresJsDatabase<typeof schema>;
const { tournaments, teams, matches, auditEvents } = schema;

/** Production storage: Postgres (Supabase) via Drizzle. */
export class PostgresTournamentRepository implements TournamentRepository {
  constructor(private readonly db: Db) {}

  async list() {
    const rows = await this.db.select().from(tournaments).orderBy(desc(tournaments.createdAt));
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const [teamRows, matchRows] = await Promise.all([
      this.db.select().from(teams).where(inArray(teams.tournamentId, ids)).orderBy(asc(teams.seed)),
      this.db.select().from(matches).where(inArray(matches.tournamentId, ids)).orderBy(asc(matches.order)),
    ]);
    return rows.map((row) =>
      toSnapshot(
        row,
        teamRows.filter((t) => t.tournamentId === row.id),
        matchRows.filter((m) => m.tournamentId === row.id),
      ),
    );
  }

  async findBySlug(slug: string) {
    const [row] = await this.db.select().from(tournaments).where(eq(tournaments.slug, slug)).limit(1);
    if (!row) return null;
    const [teamRows, matchRows] = await Promise.all([
      this.db.select().from(teams).where(eq(teams.tournamentId, row.id)).orderBy(asc(teams.seed)),
      this.db.select().from(matches).where(eq(matches.tournamentId, row.id)).orderBy(asc(matches.order)),
    ]);
    return toSnapshot(row, teamRows, matchRows);
  }

  async slugExists(slug: string) {
    const [row] = await this.db
      .select({ id: tournaments.id })
      .from(tournaments)
      .where(eq(tournaments.slug, slug))
      .limit(1);
    return Boolean(row);
  }

  async getPinHash(slug: string) {
    const [row] = await this.db
      .select({ pinHash: tournaments.pinHash })
      .from(tournaments)
      .where(eq(tournaments.slug, slug))
      .limit(1);
    return row?.pinHash ?? null;
  }

  async create({ tournament, pinHash, teams: teamList, matches: matchList, audit = [] }: NewTournament) {
    await this.db.transaction(async (tx) => {
      await tx.insert(tournaments).values({
        id: tournament.id,
        slug: tournament.slug,
        name: tournament.name,
        status: tournament.status,
        targetScore: tournament.format.targetScore,
        legs: tournament.format.legs,
        pointsForWin: tournament.format.pointsForWin,
        pinHash,
        version: tournament.version,
        createdAt: new Date(tournament.createdAt),
      });
      await tx.insert(teams).values(teamList.map((t) => ({ ...t, tournamentId: tournament.id })));
      await tx.insert(matches).values(
        matchList.map((m) => ({
          id: m.id,
          tournamentId: tournament.id,
          homeTeamId: m.homeTeamId,
          awayTeamId: m.awayTeamId,
          leg: m.leg,
          round: m.round,
          order: m.order,
          homeScore: m.result?.homeScore ?? null,
          awayScore: m.result?.awayScore ?? null,
          playedAt: m.result ? new Date(m.result.playedAt) : null,
          version: m.version,
          editCount: m.editCount,
        })),
      );
      if (audit.length) await tx.insert(auditEvents).values(audit.map(toAuditRow));
    });
    return (await this.findBySlug(tournament.slug))!;
  }

  async changeResult({ slug, matchId, expectedVersion, result, audit }: ResultChange) {
    await this.db.transaction(async (tx) => {
      const tournamentId = await this.requireId(tx, slug);
      const isEdit = audit.type === "corrected" || audit.type === "cleared";
      const updated = await tx
        .update(matches)
        .set({
          homeScore: result?.homeScore ?? null,
          awayScore: result?.awayScore ?? null,
          playedAt: result ? new Date(result.playedAt) : null,
          version: sql`${matches.version} + 1`,
          ...(isEdit ? { editCount: sql`${matches.editCount} + 1` } : {}),
        })
        .where(
          and(
            eq(matches.id, matchId),
            eq(matches.tournamentId, tournamentId),
            eq(matches.version, expectedVersion),
          ),
        )
        .returning({ id: matches.id });

      if (updated.length === 0) {
        const [exists] = await tx
          .select({ id: matches.id })
          .from(matches)
          .where(and(eq(matches.id, matchId), eq(matches.tournamentId, tournamentId)));
        throw exists
          ? new AppError("conflict", "This match was just updated by someone else.")
          : new AppError("not_found", "Match not found.");
      }

      await tx
        .update(tournaments)
        .set({ version: sql`${tournaments.version} + 1` })
        .where(eq(tournaments.id, tournamentId));
      await tx.insert(auditEvents).values(toAuditRow(audit));
    });
    return (await this.findBySlug(slug))!;
  }

  async changeStatus({ slug, status, expectedVersion, audit }: StatusChange) {
    await this.db.transaction(async (tx) => {
      const updated = await tx
        .update(tournaments)
        .set({ status, version: sql`${tournaments.version} + 1` })
        .where(and(eq(tournaments.slug, slug), eq(tournaments.version, expectedVersion)))
        .returning({ id: tournaments.id });
      if (updated.length === 0) {
        await this.requireId(tx, slug);
        throw new AppError("conflict", "The tournament was just updated by someone else.");
      }
      await tx.insert(auditEvents).values(toAuditRow(audit));
    });
    return (await this.findBySlug(slug))!;
  }

  async renameTeam({ slug, teamId, name, shortName, audit }: TeamRename) {
    await this.db.transaction(async (tx) => {
      const tournamentId = await this.requireId(tx, slug);
      const updated = await tx
        .update(teams)
        .set({ name, shortName })
        .where(and(eq(teams.id, teamId), eq(teams.tournamentId, tournamentId)))
        .returning({ id: teams.id });
      if (updated.length === 0) throw new AppError("not_found", "Team not found.");
      await tx
        .update(tournaments)
        .set({ version: sql`${tournaments.version} + 1` })
        .where(eq(tournaments.id, tournamentId));
      await tx.insert(auditEvents).values(toAuditRow(audit));
    });
    return (await this.findBySlug(slug))!;
  }

  async history(slug: string) {
    const tournamentId = await this.requireId(this.db, slug);
    const rows = await this.db
      .select()
      .from(auditEvents)
      .where(eq(auditEvents.tournamentId, tournamentId))
      .orderBy(desc(auditEvents.at));
    return rows.map<AuditEvent>((r) => ({
      id: r.id,
      tournamentId: r.tournamentId,
      matchId: r.matchId,
      type: r.type,
      before: (r.before as MatchResult | null) ?? null,
      after: (r.after as MatchResult | null) ?? null,
      reason: r.reason,
      actor: r.actor,
      device: r.device,
      at: r.at.toISOString(),
    }));
  }

  private async requireId(db: Pick<Db, "select">, slug: string) {
    const [row] = await db
      .select({ id: tournaments.id })
      .from(tournaments)
      .where(eq(tournaments.slug, slug))
      .limit(1);
    if (!row) throw new AppError("not_found", "Tournament not found.");
    return row.id;
  }
}

function toAuditRow(a: AuditEvent) {
  return {
    id: a.id,
    tournamentId: a.tournamentId,
    matchId: a.matchId,
    type: a.type,
    before: a.before,
    after: a.after,
    reason: a.reason,
    actor: a.actor,
    device: a.device,
    at: new Date(a.at),
  };
}

function toSnapshot(
  row: typeof tournaments.$inferSelect,
  teamRows: Array<typeof teams.$inferSelect>,
  matchRows: Array<typeof matches.$inferSelect>,
): TournamentSnapshot {
  const tournament: Tournament = {
    id: row.id,
    slug: row.slug,
    name: row.name,
    status: row.status,
    format: {
      targetScore: row.targetScore,
      legs: row.legs === 2 ? 2 : 1,
      pointsForWin: row.pointsForWin,
    },
    createdAt: row.createdAt.toISOString(),
    version: row.version,
  };
  return {
    tournament,
    teams: teamRows.map<Team>((t) => ({
      id: t.id,
      name: t.name,
      shortName: t.shortName,
      color: t.color as TeamColor,
      members: t.members,
      seed: t.seed,
    })),
    matches: matchRows.map<Match>((m) => ({
      id: m.id,
      homeTeamId: m.homeTeamId,
      awayTeamId: m.awayTeamId,
      leg: m.leg === 2 ? 2 : 1,
      round: m.round,
      order: m.order,
      version: m.version,
      editCount: m.editCount,
      result:
        m.homeScore !== null && m.awayScore !== null && m.playedAt
          ? { homeScore: m.homeScore, awayScore: m.awayScore, playedAt: m.playedAt.toISOString() }
          : null,
    })),
  };
}
