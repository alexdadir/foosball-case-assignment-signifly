import { randomUUID } from "node:crypto";
import type {
  ChangeStatusInput,
  ClearResultInput,
  CreateTournamentInput,
  DeleteTournamentInput,
  DrawTeamsInput,
  RecordResultInput,
  RemoveTeamInput,
  RenameTeamInput,
  SignUpSettingsInput,
  TeamEntryInput,
} from "@/contracts";
import {
  addLateFixtures,
  computeStandings,
  drawProblem,
  drawsTeams,
  entrantCount,
  findSignedUpPlayer,
  MAX_PLAYERS,
  PLAYERS_PER_TEAM,
  signUpCapacity,
  teamsFromDraw,
  formatRemovalAudit,
  generateFixtures,
  isPast,
  MAX_TEAMS,
  MIN_TEAMS,
  nextSeed,
  previewTeamRemoval,
  progress,
  resolveTeamName,
  resolveTeamNames,
  rosterConflicts,
  rosterTeam,
  sameResult,
  sameTeamEntry,
  signUpSettings,
  signUpState,
  uniqueShortName,
  uniqueShortNames,
  validateScore,
  type AuditEvent,
  type Match,
  type Player,
  type Registration,
  type SignUpClosedReason,
  type Team,
  type TournamentSnapshot,
  type TournamentStatus,
  type TournamentSummary,
} from "@/domain";
import { hashPin, verifyPin } from "./auth/pin";
import { AppError, isAppError } from "./errors";
import type { RealtimePublisher } from "./realtime/publisher";
import type { PhaseChange, TournamentRepository } from "./repositories/tournament-repository";

export type RequestContext = { device: string | null };

const SCOREKEEPER = "Scorekeeper";

/**
 * How long the score that finished a tournament can still be taken back by
 * whoever entered it (the toast's Undo lasts 10 s; this leaves slack for a
 * slow network). After that, only the scorekeeper can reopen.
 */
const FINAL_SCORE_UNDO_MS = 60_000;

const CLOSED_MESSAGES: Record<SignUpClosedReason, string> = {
  finished: "This tournament is finished, so no new teams can join.",
  closed: "This tournament isn't taking sign-ups. Ask the scorekeeper to add your team.",
  deadline: "Sign-ups have closed. The scorekeeper can still add a late team.",
  full: "Every spot is taken. If a team drops out, a spot opens up again.",
};

const PLAYER_CLOSED_MESSAGES: Record<SignUpClosedReason, string> = {
  finished: CLOSED_MESSAGES.finished,
  closed: "The teams have been drawn. Ask the scorekeeper if you'd still like to play.",
  deadline: "Sign-ups have closed. The scorekeeper can still add you before the draw.",
  full: "Every spot is taken. If someone drops out, a spot opens up again.",
};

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
    if (snapshot.tournament.status === "registration") {
      throw new AppError("locked", "Sign-ups are still open. Scores start once the fixtures are drawn.");
    }
  }

  /**
   * True while the tournament's finish was the automatic one triggered by this
   * match's score and it happened moments ago. Nothing else can change while
   * finished, so the latest status event tells whether that's still the case.
   */
  async function isFreshFinalScore(snapshot: TournamentSnapshot, matchId: string) {
    if (snapshot.tournament.status !== "finished") return false;
    const history = await repo.history(snapshot.tournament.slug);
    const lastStatus = history.find((e) => e.type === "finished" || e.type === "reopened");
    return (
      lastStatus?.type === "finished" &&
      lastStatus.matchId === matchId &&
      now().getTime() - Date.parse(lastStatus.at) <= FINAL_SCORE_UNDO_MS
    );
  }

  /** Entries can be changed or withdrawn until the fixtures are drawn; after that it's the scorekeeper's call. */
  function requireSignUps(snapshot: TournamentSnapshot) {
    if (snapshot.tournament.status !== "registration") {
      throw new AppError("locked", "The tournament has started. Ask the scorekeeper to change or remove a team.");
    }
  }

  /** Random-draw sign-ups: players join on their own until the scorekeeper draws the teams. */
  function requireDrawSignUps(snapshot: TournamentSnapshot) {
    if (drawsTeams(snapshot.tournament)) return;
    throw new AppError(
      "locked",
      snapshot.tournament.status === "registration"
        ? "This tournament takes whole teams. Sign up with a teammate instead."
        : PLAYER_CLOSED_MESSAGES[snapshot.tournament.status === "finished" ? "finished" : "closed"],
    );
  }

  function requireNotFinished(snapshot: TournamentSnapshot) {
    if (snapshot.tournament.status === "finished") throw new AppError("locked", CLOSED_MESSAGES.finished);
  }

  function requireTeam(snapshot: TournamentSnapshot, teamId: string): Team {
    const team = snapshot.teams.find((t) => t.id === teamId);
    if (!team) throw new AppError("not_found", "That team isn't signed up (any more).");
    return team;
  }

  /** The first roster conflict, pointed at its form field ("members.1", "name"). */
  function requireNoConflicts(entry: TeamEntryInput, others: Team[]) {
    const [conflict] = rosterConflicts(entry, others);
    if (!conflict) return;
    const field = conflict.field === "members" ? `members.${conflict.index}` : "name";
    throw new AppError("validation", conflict.message, { field });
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
      // Being played first, then open for sign-ups, then finished; most recent first within each.
      return snapshots
        .map((s) => toSummary(s))
        .sort((a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || b.updatedAt.localeCompare(a.updatedAt));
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
      // The last unplayed fixture's score finishes the tournament: results lock
      // and every screen crowns the champions, no scorekeeper needed.
      const finishes = !match.result && snapshot.matches.every((m) => m.id === matchId || m.result);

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
        statusChange: finishes
          ? {
              status: "finished",
              audit: audit(snapshot, { type: "finished", matchId, before: null, after: null, actor: input.actor }, ctx),
            }
          : undefined,
      });
      await broadcast(updated);
      return updated;
    },

    async clearResult(slug: string, matchId: string, input: ClearResultInput, ctx: RequestContext) {
      const snapshot = await getSnapshot(slug);
      // Taking back the score that just finished the tournament reopens it.
      const reopens = await isFreshFinalScore(snapshot, matchId);
      if (!reopens) requireActive(snapshot);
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
        statusChange: reopens
          ? {
              status: "active",
              audit: audit(
                snapshot,
                { type: "reopened", matchId, before: null, after: null, reason: input.reason, actor: input.actor },
                ctx,
              ),
            }
          : undefined,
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

    /**
     * Permanently remove a team from an active tournament (scorekeeper only).
     * Deletes all fixtures involving the team so points from games against it
     * are voided, compacts remaining match numbers, and logs the removal.
     * Deliberately does not retry on version conflicts so the scorekeeper
     * never deletes results they haven't reviewed.
     */
    async removeTeam(slug: string, teamId: string, input: RemoveTeamInput, ctx: RequestContext) {
      const snapshot = await getSnapshot(slug);
      requireActive(snapshot);
      const team = snapshot.teams.find((t) => t.id === teamId);
      if (!team) throw new AppError("not_found", "Team not found.");
      if (snapshot.teams.length <= MIN_TEAMS) {
        throw new AppError("validation", "A tournament needs at least two teams.");
      }
      if (snapshot.tournament.version !== input.expectedVersion) {
        throw new AppError("conflict", "The tournament was just updated. Review the latest standings and try again.");
      }

      const impact = previewTeamRemoval(snapshot, teamId)!;
      const updated = await repo.removeTeam({
        slug,
        expectedVersion: input.expectedVersion,
        teamId,
        audit: audit(
          snapshot,
          {
            type: "removed",
            matchId: null,
            before: null,
            after: null,
            reason: formatRemovalAudit(team.name, impact, input.reason),
            actor: input.actor || SCOREKEEPER,
          },
          ctx,
        ),
      });
      await broadcast(updated);
      return updated;
    },

    /**
     * Permanently delete a tournament in any phase (scorekeeper only).
     * Broadcasts an invalidation so open phones and TV screens discover the
     * deletion right away instead of staying frozen on stale scores.
     */
    async deleteTournament(slug: string, input: DeleteTournamentInput) {
      const snapshot = await getSnapshot(slug);
      if (snapshot.tournament.version !== input.expectedVersion) {
        throw new AppError("conflict", "This tournament was just updated. Review the latest state and try again.");
      }
      await repo.delete({ slug, expectedVersion: input.expectedVersion });
      await publisher.publish({ slug, version: snapshot.tournament.version + 1 });
    },

    /**
     * Moves the tournament through its phases. Sign-ups → play draws the
     * fixtures from the teams that are in. There's no way back: teams can
     * keep joining while it's played, so nothing ever needs redrawing.
     */
    async changeStatus(slug: string, input: ChangeStatusInput, ctx: RequestContext) {
      const snapshot = await getSnapshot(slug);
      if (snapshot.tournament.status === input.status) return snapshot;
      if (snapshot.tournament.status === "registration" && snapshot.tournament.version !== input.expectedVersion) {
        // Never draw fixtures from a team list the scorekeeper hasn't seen.
        throw new AppError("conflict", "The team list just changed. Have a look, then start again.");
      }
      requireVersion(snapshot.tournament.version, input.expectedVersion);
      if (snapshot.tournament.status === "registration" || input.status === "registration") {
        const updated = await repo.changePhase(phaseChange(snapshot, input, ctx));
        await broadcast(updated);
        return updated;
      }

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

    /**
     * With sign-ups, the tournament opens in the "registration" phase with
     * whichever teams the scorekeeper already knows (maybe none) and no
     * fixtures, unless it starts right away and others join while it's
     * played. Without sign-ups, every team is entered now and play starts
     * at once.
     */
    async createTournament(input: CreateTournamentInput): Promise<TournamentSnapshot> {
      const registration = input.registration ? normalizeRegistration(input.registration) : null;
      if (registration?.closesAt && isPast(registration.closesAt, now())) {
        throw new AppError("validation", "Pick a closing time in the future.", { field: "registration.closesAt" });
      }
      const startNow = input.startNow ?? !registration;
      const slug = await uniqueSlug(input.name);
      const players: Player[] =
        registration?.entry === "players"
          ? (input.players ?? []).map((name, i) => ({ id: newId(), name: name.trim(), seed: i + 1 }))
          : [];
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

      return repo.create({
        tournament: {
          id: newId(),
          slug,
          name: input.name,
          status: startNow ? "active" : "registration",
          format: { ...input.format, pointsForWin: 3 },
          registration,
          createdAt: now().toISOString(),
          version: 1,
        },
        pinHash: hashPin(input.pin),
        teams,
        matches: startNow ? drawFixtures(teams, input.format.legs) : [],
        players,
      });
    },

    /**
     * Sign a team up, before the start or while the tournament is played.
     * Players can while sign-ups are open (before the deadline, with a spot
     * left). The scorekeeper can add a team any time before the finish, up
     * to the grid's limit, and the spots grow to fit. Mid-tournament, the
     * newcomer's fixtures are woven into the queue; no result changes.
     * Retried on a concurrent change (a sign-up, a score) so a busy minute
     * never loses a sign-up.
     */
    async registerTeam(
      slug: string,
      entry: TeamEntryInput,
      ctx: RequestContext,
      { byScorekeeper = false }: { byScorekeeper?: boolean } = {},
    ): Promise<{ snapshot: TournamentSnapshot; team: Team }> {
      return retryOnConflict(async () => {
        const snapshot = await getSnapshot(slug);
        const { tournament, teams } = snapshot;
        requireNotFinished(snapshot);
        if (drawsTeams(tournament)) {
          throw new AppError("locked", "Teams for this tournament are drawn at random. Sign up as a player instead.");
        }
        if (byScorekeeper) {
          if (teams.length >= MAX_TEAMS) {
            throw new AppError("validation", `${MAX_TEAMS} teams is the most a tournament can have.`);
          }
        } else {
          const state = signUpState(tournament, teams.length, now());
          if (!state.open) throw new AppError("locked", CLOSED_MESSAGES[state.reason]);
        }
        requireNoConflicts(entry, teams);

        const team = rosterTeam(entry, teams, { id: newId(), seed: nextSeed(teams) });
        const settings = signUpSettings(tournament);
        const updated = await repo.addTeam({
          slug,
          expectedVersion: tournament.version,
          team,
          audit: teamAudit(snapshot, "registered", team.name, byScorekeeper ? SCOREKEEPER : team.members[0], ctx),
          registration:
            settings && teams.length >= settings.maxTeams ? { ...settings, maxTeams: teams.length + 1 } : undefined,
          fixtures: tournament.status === "active" ? lateFixtures(snapshot, team.id) : undefined,
        });
        await broadcast(updated);
        return { snapshot: updated, team };
      });
    },

    /** Fix a typo, add the teammate, rename or recolour, during sign-ups. Authorized by the route. */
    async updateTeamEntry(
      slug: string,
      teamId: string,
      entry: TeamEntryInput,
      ctx: RequestContext,
      { actor }: { actor: string | null },
    ): Promise<TournamentSnapshot> {
      return retryOnConflict(async () => {
        const snapshot = await getSnapshot(slug);
        requireSignUps(snapshot);
        const current = requireTeam(snapshot, teamId);
        const others = snapshot.teams.filter((t) => t.id !== teamId);
        requireNoConflicts(entry, others);

        const team = rosterTeam(entry, others, { id: current.id, seed: current.seed });
        if (sameTeamEntry(team, current)) return snapshot;
        const label = current.name === team.name ? team.name : `${current.name} → ${team.name}`;
        const updated = await repo.updateTeam({
          slug,
          expectedVersion: snapshot.tournament.version,
          team,
          audit: teamAudit(snapshot, "updated", label, actor ?? current.members[0], ctx),
        });
        await broadcast(updated);
        return updated;
      });
    },

    /** Take a team off the list during sign-ups; its spot opens up again. Authorized by the route. */
    async withdrawTeam(
      slug: string,
      teamId: string,
      ctx: RequestContext,
      { actor }: { actor: string | null },
    ): Promise<TournamentSnapshot> {
      return retryOnConflict(async () => {
        const snapshot = await getSnapshot(slug);
        requireSignUps(snapshot);
        const team = requireTeam(snapshot, teamId);
        const updated = await repo.removeTeam({
          slug,
          expectedVersion: snapshot.tournament.version,
          teamId,
          audit: teamAudit(snapshot, "withdrawn", team.name, actor ?? team.members[0], ctx),
        });
        await broadcast(updated);
        return updated;
      });
    },

    /**
     * The scorekeeper opens or closes sign-ups (a past deadline closes them
     * now), moves the deadline or changes the number of spots: before the
     * start or while the tournament is played.
     */
    async updateSignUps(slug: string, input: SignUpSettingsInput): Promise<TournamentSnapshot> {
      return retryOnConflict(async () => {
        const snapshot = await getSnapshot(slug);
        requireNotFinished(snapshot);
        const current = snapshot.tournament.registration;
        // Who signs up is settled when the tournament is created.
        const registration = normalizeRegistration({ ...input, entry: current?.entry });
        const entrants = entrantCount(snapshot);
        if (signUpCapacity(registration) < entrants) {
          const unit = registration.entry === "players" ? "players" : "teams";
          throw new AppError("validation", `${entrants} ${unit} are already in. Remove one first.`, {
            field: "maxTeams",
          });
        }
        if (current?.closesAt === registration.closesAt && current?.maxTeams === registration.maxTeams) {
          return snapshot;
        }
        const updated = await repo.updateRegistration({
          slug,
          expectedVersion: snapshot.tournament.version,
          registration,
        });
        await broadcast(updated);
        return updated;
      });
    },

    /**
     * Join the list for a random draw. A player signs themselves up while
     * sign-ups are open; the scorekeeper can add several names at once, also
     * after the deadline, and the spots grow to fit. A name can only be on
     * the list once. Retried on a concurrent change so a busy minute never
     * loses a sign-up.
     */
    async registerPlayers(
      slug: string,
      names: string[],
      ctx: RequestContext,
      { byScorekeeper = false }: { byScorekeeper?: boolean } = {},
    ): Promise<{ snapshot: TournamentSnapshot; players: Player[] }> {
      return retryOnConflict(async () => {
        const snapshot = await getSnapshot(slug);
        requireDrawSignUps(snapshot);
        const { tournament, players: listed } = snapshot;
        const total = listed.length + names.length;
        if (byScorekeeper) {
          if (total > MAX_PLAYERS) {
            throw new AppError(
              "validation",
              `${MAX_PLAYERS} players is the most a draw can take (${MAX_TEAMS} teams). ${MAX_PLAYERS - listed.length} more fit.`,
              { field: "names" },
            );
          }
        } else {
          if (names.length !== 1) throw new AppError("validation", "Sign up one player at a time.");
          const state = signUpState(tournament, listed.length, now());
          if (!state.open) throw new AppError("locked", PLAYER_CLOSED_MESSAGES[state.reason]);
        }
        names.forEach((name, index) => {
          const taken = findSignedUpPlayer(listed, name);
          if (taken) {
            throw new AppError("validation", `${taken.name} is already signed up.`, { field: `names.${index}` });
          }
        });

        const start = listed.reduce((max, p) => Math.max(max, p.seed), 0);
        const added = names.map<Player>((name, i) => ({ id: newId(), name: name.trim(), seed: start + i + 1 }));
        const settings = signUpSettings(tournament);
        const neededTeams = Math.ceil(total / PLAYERS_PER_TEAM);
        const updated = await repo.addPlayers({
          slug,
          expectedVersion: tournament.version,
          players: added,
          audit: added.map((p) =>
            audit(
              snapshot,
              {
                type: "joined",
                matchId: null,
                before: null,
                after: null,
                reason: p.name,
                actor: byScorekeeper ? SCOREKEEPER : p.name,
              },
              ctx,
            ),
          ),
          registration:
            settings && neededTeams > settings.maxTeams ? { ...settings, maxTeams: neededTeams } : undefined,
        });
        await broadcast(updated);
        return { snapshot: updated, players: added };
      });
    },

    /** Take a player off the draw list; their spot opens up again. Authorized by the route. */
    async withdrawPlayer(
      slug: string,
      playerId: string,
      ctx: RequestContext,
      { actor }: { actor: string | null },
    ): Promise<TournamentSnapshot> {
      return retryOnConflict(async () => {
        const snapshot = await getSnapshot(slug);
        requireDrawSignUps(snapshot);
        const player = snapshot.players.find((p) => p.id === playerId);
        if (!player) throw new AppError("not_found", "That player isn't signed up (any more).");
        const updated = await repo.removePlayer({
          slug,
          expectedVersion: snapshot.tournament.version,
          playerId,
          audit: audit(
            snapshot,
            { type: "left", matchId: null, before: null, after: null, reason: player.name, actor: actor ?? player.name },
            ctx,
          ),
        });
        await broadcast(updated);
        return updated;
      });
    },

    /**
     * Lock in the random teams and start (scorekeeper only). The shuffle is
     * the scorekeeper's, previewed on their screen; this checks it splits
     * exactly the list they saw into pairs (and one solo player when the
     * count is odd), then creates the teams, draws the fixtures, clears the
     * list and closes sign-ups in one write. Never retried: a list that
     * changed under the scorekeeper means they should look again.
     */
    async drawTeams(slug: string, input: DrawTeamsInput, ctx: RequestContext): Promise<TournamentSnapshot> {
      const snapshot = await getSnapshot(slug);
      requireDrawSignUps(snapshot);
      if (snapshot.tournament.version !== input.expectedVersion) {
        throw new AppError("conflict", "Someone just signed up or left. Have a look, then draw again.");
      }
      const problem = drawProblem(input.teams, snapshot.players.map((p) => p.id));
      if (problem) throw new AppError("validation", problem);

      const byId = new Map(snapshot.players.map((p) => [p.id, p]));
      const teams = teamsFromDraw(
        input.teams.map((group) => group.map((id) => byId.get(id)!)),
        newId,
      );
      const updated = await repo.drawTeams({
        slug,
        expectedVersion: input.expectedVersion,
        teams,
        matches: drawFixtures(teams, snapshot.tournament.format.legs),
        audit: audit(
          snapshot,
          {
            type: "drawn",
            matchId: null,
            before: null,
            after: null,
            reason: `${snapshot.players.length} players → ${teams.length} teams`,
            actor: input.actor,
          },
          ctx,
        ),
      });
      await broadcast(updated);
      return updated;
    },

    async checkPin(slug: string, pin: string): Promise<boolean> {
      const hash = await repo.getPinHash(slug);
      if (!hash) throw new AppError("not_found", "Tournament not found.");
      return verifyPin(pin, hash);
    },
  };

  function teamAudit(
    snapshot: TournamentSnapshot,
    type: Extract<AuditEvent["type"], "registered" | "updated" | "withdrawn">,
    teamName: string,
    actor: string,
    ctx: RequestContext,
  ) {
    return audit(snapshot, { type, matchId: null, before: null, after: null, reason: teamName, actor }, ctx);
  }

  function drawFixtures(teams: Team[], legs: 1 | 2): Match[] {
    const ids = [...teams].sort((a, b) => a.seed - b.seed).map((t) => t.id);
    return generateFixtures(ids, legs).map((f) => ({ ...f, id: newId(), result: null, version: 1, editCount: 0 }));
  }

  /** What joining mid-tournament changes: the newcomer's fixtures, and the order of the ones still to play. */
  function lateFixtures({ tournament, teams, matches }: TournamentSnapshot, teamId: string) {
    const opponents = [...teams].sort((a, b) => a.seed - b.seed).map((t) => t.id);
    const next = addLateFixtures(matches, teamId, opponents, tournament.format.legs, newId);
    const before = new Map(matches.map((m) => [m.id, m.order]));
    return {
      added: next.filter((m) => !before.has(m.id)),
      reordered: next.filter((m) => before.has(m.id) && before.get(m.id) !== m.order).map(({ id, order }) => ({ id, order })),
    };
  }

  function phaseChange(snapshot: TournamentSnapshot, input: ChangeStatusInput, ctx: RequestContext): PhaseChange {
    const { tournament, teams } = snapshot;
    const base = { slug: tournament.slug, expectedVersion: tournament.version };

    if (tournament.status === "registration" && input.status === "active") {
      if (drawsTeams(tournament)) {
        throw new AppError("validation", "Draw the teams to start: everyone signed up on their own.");
      }
      if (teams.length < MIN_TEAMS) {
        throw new AppError("validation", "You need at least two teams to start the tournament.");
      }
      return {
        ...base,
        status: "active",
        registration: tournament.registration,
        matches: drawFixtures(teams, tournament.format.legs),
        audit: audit(snapshot, { type: "started", matchId: null, before: null, after: null, actor: input.actor }, ctx),
      };
    }

    throw new AppError(
      "validation",
      tournament.status === "finished"
        ? "A finished tournament can't go back to sign-ups."
        : "The tournament has started, so there's no going back to sign-ups. New teams can still join while it's played.",
    );
  }

  async function uniqueSlug(name: string) {
    const base = slugify(name) || "tournament";
    if (!(await repo.slugExists(base))) return base;
    for (let i = 2; i < 50; i++) {
      if (!(await repo.slugExists(`${base}-${i}`))) return `${base}-${i}`;
    }
    return `${base}-${newId().slice(0, 6)}`;
  }
}

const STATUS_ORDER: Record<TournamentStatus, number> = { active: 0, registration: 1, finished: 2 };

/** Only conflicts are retried: everything else (closed, full, taken name) is a real answer. */
async function retryOnConflict<T>(attempt: () => Promise<T>, tries = 4): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await attempt();
    } catch (error) {
      if (i >= tries || !(isAppError(error) && error.code === "conflict")) throw error;
    }
  }
}

function normalizeRegistration(input: SignUpSettingsInput): Registration {
  return {
    closesAt: input.closesAt ? new Date(input.closesAt).toISOString() : null,
    maxTeams: input.maxTeams,
    entry: input.entry ?? "teams",
  };
}

export function toSummary(snapshot: TournamentSnapshot): TournamentSummary {
  const { tournament, teams, matches, players } = snapshot;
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
    registration: tournament.registration,
    playerCount: players.length,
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
