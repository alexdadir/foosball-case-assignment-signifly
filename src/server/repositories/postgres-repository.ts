import { and, asc, desc, eq, inArray, sql } from "drizzle-orm";
import type { PostgresJsDatabase } from "drizzle-orm/postgres-js";
import type {
  AuditEvent,
  Match,
  MatchResult,
  Player,
  Registration,
  Team,
  TeamColor,
  Tournament,
  TournamentSnapshot,
} from "@/domain";
import * as schema from "../db/schema";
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

type Db = PostgresJsDatabase<typeof schema>;
type Tx = Parameters<Parameters<Db["transaction"]>[0]>[0];
const { tournaments, teams, matches, players, auditEvents } = schema;

/** Production storage: Postgres (Supabase) via Drizzle. */
export class PostgresTournamentRepository implements TournamentRepository {
  constructor(private readonly db: Db) {}

  async list() {
    const rows = await this.db.select().from(tournaments).orderBy(desc(tournaments.createdAt));
    if (rows.length === 0) return [];
    const ids = rows.map((r) => r.id);
    const [teamRows, matchRows, playerRows] = await Promise.all([
      this.db.select().from(teams).where(inArray(teams.tournamentId, ids)).orderBy(asc(teams.seed)),
      this.db.select().from(matches).where(inArray(matches.tournamentId, ids)).orderBy(asc(matches.order)),
      this.db.select().from(players).where(inArray(players.tournamentId, ids)).orderBy(asc(players.seed)),
    ]);
    return rows.map((row) =>
      toSnapshot(
        row,
        teamRows.filter((t) => t.tournamentId === row.id),
        matchRows.filter((m) => m.tournamentId === row.id),
        playerRows.filter((p) => p.tournamentId === row.id),
      ),
    );
  }

  async findBySlug(slug: string) {
    const [row] = await this.db.select().from(tournaments).where(eq(tournaments.slug, slug)).limit(1);
    if (!row) return null;
    const [teamRows, matchRows, playerRows] = await Promise.all([
      this.db.select().from(teams).where(eq(teams.tournamentId, row.id)).orderBy(asc(teams.seed)),
      this.db.select().from(matches).where(eq(matches.tournamentId, row.id)).orderBy(asc(matches.order)),
      this.db.select().from(players).where(eq(players.tournamentId, row.id)).orderBy(asc(players.seed)),
    ]);
    return toSnapshot(row, teamRows, matchRows, playerRows);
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

  async create({
    tournament,
    pinHash,
    teams: teamList,
    matches: matchList,
    players: playerList = [],
    audit = [],
  }: NewTournament) {
    await this.db.transaction(async (tx) => {
      await tx.insert(tournaments).values({
        id: tournament.id,
        slug: tournament.slug,
        name: tournament.name,
        status: tournament.status,
        targetScore: tournament.format.targetScore,
        legs: tournament.format.legs,
        pointsForWin: tournament.format.pointsForWin,
        ...registrationColumns(tournament.registration),
        pinHash,
        version: tournament.version,
        createdAt: new Date(tournament.createdAt),
      });
      // A tournament that opens sign-ups may start with no teams and no fixtures.
      if (teamList.length) await tx.insert(teams).values(teamList.map((t) => ({ ...t, tournamentId: tournament.id })));
      if (matchList.length) await tx.insert(matches).values(matchList.map((m) => toMatchRow(m, tournament.id)));
      if (playerList.length) {
        await tx.insert(players).values(playerList.map((p) => ({ ...p, tournamentId: tournament.id })));
      }
      if (audit.length) await tx.insert(auditEvents).values(audit.map(toAuditRow));
    });
    return (await this.findBySlug(tournament.slug))!;
  }

  async changeResult({ slug, matchId, expectedVersion, result, audit, statusChange }: ResultChange) {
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
        .set({
          version: sql`${tournaments.version} + 1`,
          ...(statusChange ? { status: statusChange.status } : {}),
        })
        .where(eq(tournaments.id, tournamentId));
      await tx.insert(auditEvents).values(toAuditRow(audit));
      if (statusChange) await tx.insert(auditEvents).values(toAuditRow(statusChange.audit));
    });
    return (await this.findBySlug(slug))!;
  }

  async changeStatus({ slug, status, expectedVersion, audit }: StatusChange) {
    await this.db.transaction(async (tx) => {
      await this.claimVersion(tx, slug, expectedVersion, { status });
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

  async addTeam({ slug, expectedVersion, team, audit, registration, fixtures }: TeamAddition) {
    await this.db.transaction(async (tx) => {
      const tournamentId = await this.claimVersion(
        tx,
        slug,
        expectedVersion,
        registration ? registrationColumns(registration) : {},
      );
      await tx.insert(teams).values({ ...team, tournamentId });
      if (fixtures) {
        // Only the play order moves; results, versions and edit counts stay as they are.
        for (const { id, order } of fixtures.reordered) {
          await tx
            .update(matches)
            .set({ order })
            .where(and(eq(matches.id, id), eq(matches.tournamentId, tournamentId)));
        }
        if (fixtures.added.length) {
          await tx.insert(matches).values(fixtures.added.map((m) => toMatchRow(m, tournamentId)));
        }
      }
      await tx.insert(auditEvents).values(toAuditRow(audit));
    });
    return (await this.findBySlug(slug))!;
  }

  async updateTeam({ slug, expectedVersion, team, audit }: TeamUpdate) {
    await this.db.transaction(async (tx) => {
      const tournamentId = await this.claimVersion(tx, slug, expectedVersion);
      const updated = await tx
        .update(teams)
        .set({ name: team.name, shortName: team.shortName, color: team.color, members: team.members })
        .where(and(eq(teams.id, team.id), eq(teams.tournamentId, tournamentId)))
        .returning({ id: teams.id });
      if (updated.length === 0) throw new AppError("not_found", "Team not found.");
      await tx.insert(auditEvents).values(toAuditRow(audit));
    });
    return (await this.findBySlug(slug))!;
  }

  async removeTeam({ slug, expectedVersion, teamId, audit }: TeamRemoval) {
    await this.db.transaction(async (tx) => {
      const tournamentId = await this.claimVersion(tx, slug, expectedVersion);
      // Matches referencing the team go with it (ON DELETE CASCADE).
      const removed = await tx
        .delete(teams)
        .where(and(eq(teams.id, teamId), eq(teams.tournamentId, tournamentId)))
        .returning({ id: teams.id });
      if (removed.length === 0) throw new AppError("not_found", "Team not found.");
      // Keep remaining match numbers contiguous (#1..#N) in their original play order.
      await tx.execute(sql`
        WITH ordered AS (
          SELECT ${matches.id} AS id, row_number() OVER (ORDER BY ${matches.order} ASC) AS next_order
          FROM ${matches}
          WHERE ${matches.tournamentId} = ${tournamentId}
        )
        UPDATE ${matches}
        SET "order" = ordered.next_order
        FROM ordered
        WHERE ${matches.id} = ordered.id
          AND ${matches.order} <> ordered.next_order
      `);
      await tx.insert(auditEvents).values(toAuditRow(audit));
    });
    return (await this.findBySlug(slug))!;
  }

  async delete({ slug, expectedVersion }: TournamentDeletion) {
    await this.db.transaction(async (tx) => {
      const [deleted] = await tx
        .delete(tournaments)
        .where(and(eq(tournaments.slug, slug), eq(tournaments.version, expectedVersion)))
        .returning({ id: tournaments.id });
      if (!deleted) {
        await this.requireId(tx, slug);
        throw new AppError("conflict", "The tournament was just updated by someone else.");
      }
    });
  }

  async updateRegistration({ slug, expectedVersion, registration }: RegistrationUpdate) {
    await this.db.transaction(async (tx) => {
      await this.claimVersion(tx, slug, expectedVersion, registrationColumns(registration));
    });
    return (await this.findBySlug(slug))!;
  }

  async changePhase({ slug, expectedVersion, status, registration, matches: matchList, audit }: PhaseChange) {
    await this.db.transaction(async (tx) => {
      const tournamentId = await this.claimVersion(tx, slug, expectedVersion, {
        status,
        ...registrationColumns(registration),
      });
      await tx.delete(matches).where(eq(matches.tournamentId, tournamentId));
      if (matchList.length) await tx.insert(matches).values(matchList.map((m) => toMatchRow(m, tournamentId)));
      await tx.insert(auditEvents).values(toAuditRow(audit));
    });
    return (await this.findBySlug(slug))!;
  }

  async addPlayers({ slug, expectedVersion, players: playerList, audit, registration }: PlayerAddition) {
    await this.db.transaction(async (tx) => {
      const tournamentId = await this.claimVersion(
        tx,
        slug,
        expectedVersion,
        registration ? registrationColumns(registration) : {},
      );
      await tx.insert(players).values(playerList.map((p) => ({ ...p, tournamentId })));
      await tx.insert(auditEvents).values(audit.map(toAuditRow));
    });
    return (await this.findBySlug(slug))!;
  }

  async removePlayer({ slug, expectedVersion, playerId, audit }: PlayerRemoval) {
    await this.db.transaction(async (tx) => {
      const tournamentId = await this.claimVersion(tx, slug, expectedVersion);
      const removed = await tx
        .delete(players)
        .where(and(eq(players.id, playerId), eq(players.tournamentId, tournamentId)))
        .returning({ id: players.id });
      if (removed.length === 0) throw new AppError("not_found", "That player isn't signed up (any more).");
      await tx.insert(auditEvents).values(toAuditRow(audit));
    });
    return (await this.findBySlug(slug))!;
  }

  async drawTeams({ slug, expectedVersion, teams: teamList, matches: matchList, audit }: TeamDraw) {
    await this.db.transaction(async (tx) => {
      const tournamentId = await this.claimVersion(tx, slug, expectedVersion, {
        status: "active",
        ...registrationColumns(null),
      });
      await tx.delete(players).where(eq(players.tournamentId, tournamentId));
      await tx.insert(teams).values(teamList.map((t) => ({ ...t, tournamentId })));
      if (matchList.length) await tx.insert(matches).values(matchList.map((m) => toMatchRow(m, tournamentId)));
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

  /**
   * Bumps the tournament version only if it is still `expectedVersion`, in
   * the same transaction as the change, so a concurrent writer gets a
   * conflict instead of a lost update.
   */
  private async claimVersion(
    tx: Tx,
    slug: string,
    expectedVersion: number,
    patch: Partial<typeof tournaments.$inferInsert> = {},
  ) {
    const [row] = await tx
      .update(tournaments)
      .set({ ...patch, version: sql`${tournaments.version} + 1` })
      .where(and(eq(tournaments.slug, slug), eq(tournaments.version, expectedVersion)))
      .returning({ id: tournaments.id });
    if (!row) {
      await this.requireId(tx, slug);
      throw new AppError("conflict", "The tournament was just updated by someone else.");
    }
    return row.id;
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

function registrationColumns(registration: Registration | null) {
  return {
    registrationMaxTeams: registration?.maxTeams ?? null,
    registrationClosesAt: registration?.closesAt ? new Date(registration.closesAt) : null,
    registrationEntry: registration?.entry ?? "teams",
  };
}

function toMatchRow(m: Match, tournamentId: string) {
  return {
    id: m.id,
    tournamentId,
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
  };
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
  playerRows: Array<typeof players.$inferSelect>,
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
    registration:
      row.registrationMaxTeams === null
        ? null
        : {
            maxTeams: row.registrationMaxTeams,
            closesAt: row.registrationClosesAt?.toISOString() ?? null,
            entry: row.registrationEntry,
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
    players: playerRows.map<Player>((p) => ({ id: p.id, name: p.name, seed: p.seed })),
  };
}
