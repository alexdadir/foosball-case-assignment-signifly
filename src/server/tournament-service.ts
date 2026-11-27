import { randomUUID } from "node:crypto";
import type {
  ChangeStatusInput,
  ClearResultInput,
  CreateTournamentInput,
  RecordResultInput,
  RenameTeamInput,
} from "@/contracts";
import {
  computeStandings,
  generateFixtures,
  progress,
  resolveTeamName,
  resolveTeamNames,
  sameResult,
  uniqueShortName,
  uniqueShortNames,
  validateScore,
  type AuditEvent,
  type Match,
  type Team,
  type TournamentSnapshot,
  type TournamentSummary,
} from "@/domain";
import { hashPin, verifyPin } from "./auth/pin";
import { AppError } from "./errors";
import type { RealtimePublisher } from "./realtime/publisher";
import type { TournamentRepository } from "./repositories/tournament-repository";

export type RequestContext = { device: string | null };

export type ServiceDeps = {
  repo: TournamentRepository;
  publisher: RealtimePublisher;
  now?: () => Date;
  newId?: () => string;
};

export type TournamentService = ReturnType<typeof createTournamentService>;

/**
 * Use-cases. This is where the rules that keep scores trustworthy live:
 * the server validates every write against the domain, standings are never
 * accepted from clients, every change is signed and audited, changing a
 * score needs a reason, and finished tournaments are read-only.
 * Framework-free so it is easy to test and to port.
 */
export function createTournamentService({ repo, publisher, now = () => new Date(), newId = randomUUID }: ServiceDeps) {
  async function getSnapshot(slug: string): Promise<TournamentSnapshot> {
    const snapshot = await repo.findBySlug(slug);
    if (!snapshot) throw new AppError("not_found", "Tournament not found.");
    return snapshot;
  }

  function requireMatch(snapshot: TournamentSnapshot, matchId: string): Match {
    const match = snapshot.matches.find((m) => m.id === matchId);
    if (!match) throw new AppError("not_found", "Match not found.");
    return match;
  }

  function requireActive(snapshot: TournamentSnapshot) {
    if (snapshot.tournament.status === "finished") {
      throw new AppError("locked", "This tournament is finished — results are locked.");
    }
  }

  function requireVersion(actual: number, expected: number) {
    if (actual !== expected) {
      throw new AppError("conflict", "This was just updated by someone else. Review the latest result and try again.");
    }
  }

  function audit(
    snapshot: TournamentSnapshot,
    fields: Pick<AuditEvent, "type" | "matchId" | "before" | "after"> & {
      reason?: string;
      actor?: string;
    },
    ctx: RequestContext,
  ): AuditEvent {
    return {
      id: newId(),
      tournamentId: snapshot.tournament.id,
      matchId: fields.matchId,
      type: fields.type,
      before: fields.before,
      after: fields.after,
      reason: fields.reason || null,
      actor: fields.actor || null,
      device: ctx.device,
      at: now().toISOString(),
    };
  }

  async function broadcast(snapshot: TournamentSnapshot) {
    await publisher.publish({ slug: snapshot.tournament.slug, version: snapshot.tournament.version });
  }

  return {
    getSnapshot,

    async listSummaries(): Promise<TournamentSummary[]> {
      const snapshots = await repo.list();
      return snapshots
        .map((s) => toSummary(s))
        .sort((a, b) =>
          a.status === b.status ? b.updatedAt.localeCompare(a.updatedAt) : a.status === "active" ? -1 : 1,
        );
    },

    async history(slug: string) {
      return repo.history(slug);
    },

    async recordResult(slug: string, matchId: string, input: RecordResultInput, ctx: RequestContext) {
      const snapshot = await getSnapshot(slug);
      requireActive(snapshot);
      const match = requireMatch(snapshot, matchId);
      const invalid = validateScore(input.homeScore, input.awayScore, snapshot.tournament.format);
      if (invalid) throw new AppError("validation", invalid.message, invalid);
      requireVersion(match.version, input.expectedVersion);
      if (match.result && !input.reason) {
        throw new AppError("validation", "Say why you're changing the score — it's shown in the history.");
      }

      const result = {
        homeScore: input.homeScore,
        awayScore: input.awayScore,
        // A correction keeps the original play time so "latest result" doesn't jump around.
        playedAt: match.result?.playedAt ?? now().toISOString(),
      };
      if (sameResult(match.result, result)) return snapshot;

      const updated = await repo.changeResult({
        slug,
        matchId,
        expectedVersion: input.expectedVersion,
        result,
        audit: audit(
          snapshot,
          {
            type: match.result ? "corrected" : "recorded",
            matchId,
            before: match.result,
            after: result,
            reason: input.reason,
            actor: input.actor,
          },
          ctx,
        ),
      });
      await broadcast(updated);
      return updated;
    },

    async clearResult(slug: string, matchId: string, input: ClearResultInput, ctx: RequestContext) {
      const snapshot = await getSnapshot(slug);
      requireActive(snapshot);
      const match = requireMatch(snapshot, matchId);
      requireVersion(match.version, input.expectedVersion);
      if (!match.result) return snapshot;

      const updated = await repo.changeResult({
        slug,
        matchId,
        expectedVersion: input.expectedVersion,
        result: null,
        audit: audit(
          snapshot,
          { type: "cleared", matchId, before: match.result, after: null, reason: input.reason, actor: input.actor },
          ctx,
        ),
      });
      await broadcast(updated);
      return updated;
    },

    /**
     * Give a team a name, or an empty one to go back to its players' names.
     * Signed and logged like a score change; the monogram follows the name.
     */
    async renameTeam(slug: string, teamId: string, input: RenameTeamInput, ctx: RequestContext) {
      const snapshot = await getSnapshot(slug);
      requireActive(snapshot);
      const team = snapshot.teams.find((t) => t.id === teamId);
      if (!team) throw new AppError("not_found", "Team not found.");
      const others = snapshot.teams.filter((t) => t.id !== teamId);

      const name = resolveTeamName(team.members, input.name, others.map((t) => t.name));
      if (name === team.name) return snapshot;
      if (others.some((t) => t.name.toLowerCase() === name.toLowerCase())) {
        throw new AppError("validation", `Another team is already called ${name}.`);
      }

      const updated = await repo.renameTeam({
        slug,
        teamId,
        name,
        shortName: uniqueShortName(name, others.map((t) => t.shortName)),
        audit: audit(
          snapshot,
          {
            type: "renamed",
            matchId: null,
            before: null,
            after: null,
            reason: `${team.name} → ${name}`,
            actor: input.actor,
          },
          ctx,
        ),
      });
      await broadcast(updated);
      return updated;
    },

    async changeStatus(slug: string, input: ChangeStatusInput, ctx: RequestContext) {
      const snapshot = await getSnapshot(slug);
      if (snapshot.tournament.status === input.status) return snapshot;
      requireVersion(snapshot.tournament.version, input.expectedVersion);

      const updated = await repo.changeStatus({
        slug,
        status: input.status,
        expectedVersion: input.expectedVersion,
        audit: audit(
          snapshot,
          {
            type: input.status === "finished" ? "finished" : "reopened",
            matchId: null,
            before: null,
            after: null,
            actor: input.actor,
          },
          ctx,
        ),
      });
      await broadcast(updated);
      return updated;
    },

    async createTournament(input: CreateTournamentInput): Promise<TournamentSnapshot> {
      const slug = await uniqueSlug(input.name);
      // Teams without a name go by their players' names ("Alex & Signe").
      const names = resolveTeamNames(input.teams);
      const shortNames = uniqueShortNames(names);
      const teams: Team[] = input.teams.map((t, i) => ({
        id: newId(),
        name: names[i],
        shortName: shortNames[i],
        color: t.color,
        members: t.members,
        seed: i + 1,
      }));
      const matches: Match[] = generateFixtures(
        teams.map((t) => t.id),
        input.format.legs,
      ).map((f) => ({ ...f, id: newId(), result: null, version: 1, editCount: 0 }));

      return repo.create({
        tournament: {
          id: newId(),
          slug,
          name: input.name,
          status: "active",
          format: { ...input.format, pointsForWin: 3 },
          createdAt: now().toISOString(),
          version: 1,
        },
        pinHash: hashPin(input.pin),
        teams,
        matches,
      });
    },

    async checkPin(slug: string, pin: string): Promise<boolean> {
      const hash = await repo.getPinHash(slug);
      if (!hash) throw new AppError("not_found", "Tournament not found.");
      return verifyPin(pin, hash);
    },
  };

  async function uniqueSlug(name: string) {
    const base = slugify(name) || "tournament";
    if (!(await repo.slugExists(base))) return base;
    for (let i = 2; i < 50; i++) {
      if (!(await repo.slugExists(`${base}-${i}`))) return `${base}-${i}`;
    }
    return `${base}-${newId().slice(0, 6)}`;
  }
}

export function toSummary(snapshot: TournamentSnapshot): TournamentSummary {
  const { tournament, teams, matches } = snapshot;
  const { played, total } = progress(matches);
  const leader = played > 0 ? computeStandings(teams, matches, tournament.format)[0]?.team : null;
  const lastPlayed = matches
    .map((m) => m.result?.playedAt)
    .filter((d): d is string => Boolean(d))
    .sort()
    .at(-1);
  return {
    slug: tournament.slug,
    name: tournament.name,
    status: tournament.status,
    teamCount: teams.length,
    played,
    total,
    leader: leader ? { name: leader.name, shortName: leader.shortName, color: leader.color } : null,
    updatedAt: lastPlayed ?? tournament.createdAt,
  };
}

export function slugify(value: string) {
  return value
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/æ/gi, "ae")
    .replace(/ø/gi, "o")
    .replace(/å/gi, "a")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}
