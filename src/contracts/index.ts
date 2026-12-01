/**
 * The HTTP contract between the UI and any backend.
 *
 * Everything the client sends or receives is described here with Zod, so a
 * different backend (Laravel, .NET, …) can implement the same endpoints and
 * the frontend only needs a new base URL.
 *
 *   GET    /api/tournaments                                   → TournamentSummary[]
 *   POST   /api/tournaments                  CreateTournament → { slug }
 *   GET    /api/tournaments/:slug                             → TournamentSnapshot
 *   DELETE /api/tournaments/:slug         DeleteTournament    → { deleted: true }    (scorekeeper PIN)
 *   GET    /api/tournaments/:slug/history                     → AuditEvent[]
 *   PUT    /api/tournaments/:slug/matches/:id/result  RecordResult → TournamentSnapshot   (anyone, signed)
 *   DELETE /api/tournaments/:slug/matches/:id/result  ClearResult  → TournamentSnapshot   (anyone, signed)
 *   PUT    /api/tournaments/:slug/teams/:id      RenameTeam   → TournamentSnapshot   (anyone, signed)
 *   DELETE /api/tournaments/:slug/teams/:id      RemoveTeam   → TournamentSnapshot   (scorekeeper PIN)
 *   POST   /api/tournaments/:slug/status     ChangeStatus     → TournamentSnapshot   (scorekeeper PIN)
 *   GET    /api/tournaments/:slug/session                     → SessionInfo
 *   POST   /api/tournaments/:slug/session    Unlock           → SessionInfo
 *   DELETE /api/tournaments/:slug/session                     → SessionInfo
 *
 * Sign-ups (while the tournament's status is "registration"):
 *   POST   /api/tournaments/:slug/registrations         RegisterTeam    → RegisteredTeam      (anyone while open; scorekeeper any time)
 *   PUT    /api/tournaments/:slug/registrations/:id     UpdateTeamEntry → TournamentSnapshot  (the team's own browser, or scorekeeper)
 *   DELETE /api/tournaments/:slug/registrations/:id     WithdrawTeam    → TournamentSnapshot  (the team's own browser, or scorekeeper)
 *   PUT    /api/tournaments/:slug/registration          SignUpSettings  → TournamentSnapshot  (scorekeeper)
 *   Starting the tournament is ChangeStatus to "active" (draws the fixtures);
 *   ChangeStatus back to "registration" reopens sign-ups until the first score.
 *
 * Random teams (sign-ups with `entry: "players"`): everyone signs up on their own,
 * then the scorekeeper draws the teams, which also starts the tournament:
 *   POST   /api/tournaments/:slug/players               RegisterPlayers → RegisteredPlayers   (anyone while open: one name; scorekeeper: several)
 *   DELETE /api/tournaments/:slug/players/:id           WithdrawPlayer  → TournamentSnapshot  (the player's own browser, or scorekeeper)
 *   POST   /api/tournaments/:slug/draw                  DrawTeams       → TournamentSnapshot  (scorekeeper)
 *
 * Realtime: a "tournament.changed" event `{ slug, version }` on channel
 * `tournament:<slug>`. It carries no data — clients refetch the snapshot — so
 * a spoofed event can never change a score.
 */
import { z } from "zod";
import { MAX_PLAYERS, MAX_TEAMS, MIN_TEAMS, PLAYERS_PER_TEAM } from "@/domain/registration";
import { resolveTeamNames } from "@/domain/teams";
import { TEAM_COLORS, type TournamentSnapshot } from "@/domain/types";

export { MAX_PLAYERS, MAX_TEAMS, MIN_TEAMS };

const tournamentName = z.string().trim().min(1, "Required").max(60, "Keep it under 60 characters");
const actor = z.string().trim().max(40).optional();
/** Score changes are open to everyone, but never anonymous. */
const signedBy = z.string().trim().min(1, "Add your name").max(40, "Keep it under 40 characters");
const reason = z.string().trim().max(140);
const teamColor = z.enum(TEAM_COLORS);
const playerName = z.string().trim().min(1, "Add a name").max(40, "Keep it under 40 characters");
const teamName = z.string().trim().max(40, "Keep it under 40 characters");

/**
 * Enter or change a match result. Anyone can do it; what keeps it honest is
 * that it's never silent: every change is signed, changing an existing score
 * needs a reason (checked by the use-case), and it all lands in the public
 * history and on every screen.
 */
export const RecordResultSchema = z.object({
  homeScore: z.number().int().min(0),
  awayScore: z.number().int().min(0),
  /** Version the client based its edit on — rejects silent overwrites. */
  expectedVersion: z.number().int().min(1),
  reason: reason.optional(),
  actor: signedBy,
});
export type RecordResultInput = z.infer<typeof RecordResultSchema>;

/**
 * Give a team a name — or an empty name to go back to its players' names.
 * Open to everyone, like scores, and signed like scores.
 */
export const RenameTeamSchema = z.object({
  name: z.string().trim().max(40, "Keep it under 40 characters"),
  actor: signedBy,
});
export type RenameTeamInput = z.infer<typeof RenameTeamSchema>;

/**
 * Remove a team from an active tournament (scorekeeper only). Deletes all of
 * its fixtures and played results so points won against it are voided.
 */
export const RemoveTeamSchema = z.object({
  /** Tournament version the scorekeeper reviewed in the impact preview. */
  expectedVersion: z.number().int().min(1),
  /** Optional explanation shown in the public history. */
  reason: reason.optional(),
  actor,
});
export type RemoveTeamInput = z.infer<typeof RemoveTeamSchema>;

/**
 * Permanently delete a tournament in any phase (scorekeeper only).
 */
export const DeleteTournamentSchema = z.object({
  /** Tournament version the scorekeeper reviewed before deleting. */
  expectedVersion: z.number().int().min(1),
});
export type DeleteTournamentInput = z.infer<typeof DeleteTournamentSchema>;

export const ClearResultSchema = z.object({
  expectedVersion: z.number().int().min(1),
  reason: reason.min(1, "Say why you're removing it"),
  actor: signedBy,
});
export type ClearResultInput = z.infer<typeof ClearResultSchema>;

/**
 * Move the tournament through its phases (scorekeeper only):
 * registration → active draws the fixtures; active → registration goes back
 * to sign-ups (only before the first score); active ⇄ finished locks and
 * unlocks results.
 */
export const ChangeStatusSchema = z.object({
  status: z.enum(["registration", "active", "finished"]),
  expectedVersion: z.number().int().min(1),
  actor,
});
export type ChangeStatusInput = z.infer<typeof ChangeStatusSchema>;

export const UnlockSchema = z.object({
  pin: z.string().regex(/^\d{4,8}$/, "PIN is 4–8 digits"),
});

/** One team: 1–2 players, an optional name (it defaults to "Alex & Signe") and a colour. */
const TeamFields = z.object({
  name: teamName,
  members: z.array(playerName).min(1, "Add at least one player").max(2),
  color: teamColor,
});

function noDuplicatePlayers(value: { members: string[] }, ctx: z.RefinementCtx) {
  const seen = value.members.map((m) => m.toLowerCase());
  seen.forEach((m, i) => {
    if (seen.indexOf(m) !== i) {
      ctx.addIssue({ code: "custom", path: ["members", i], message: "Player names on a team must be different" });
    }
  });
}

export const CreateTeamSchema = TeamFields;

/** A team as it signs up, or as its entry is changed during sign-ups. */
export const TeamEntrySchema = TeamFields.superRefine(noDuplicatePlayers);
export type TeamEntryInput = z.infer<typeof TeamEntrySchema>;

export const RegisterTeamSchema = TeamFields.extend({
  /** Added from the scorekeeper console: allowed after the deadline, logged as the scorekeeper. */
  byScorekeeper: z.boolean().optional(),
}).superRefine(noDuplicatePlayers);
export type RegisterTeamInput = z.infer<typeof RegisterTeamSchema>;

export const UpdateTeamEntrySchema = TeamFields.extend({
  /** Who is making the change, for the history. Defaults to the team's first player. */
  actor,
}).superRefine(noDuplicatePlayers);
export type UpdateTeamEntryInput = z.infer<typeof UpdateTeamEntrySchema>;

export const WithdrawTeamSchema = z.object({ actor });
export type WithdrawTeamInput = z.infer<typeof WithdrawTeamSchema>;

/** Deadline and number of spots for self-service sign-ups. */
export const SignUpSettingsSchema = z.object({
  closesAt: z.iso.datetime({ offset: true }).nullable(),
  maxTeams: z.number().int().min(MIN_TEAMS).max(MAX_TEAMS),
  /**
   * Who signs up: whole teams, or single players for a random draw. Chosen
   * when the tournament is created; leave out when changing the settings.
   */
  entry: z.enum(["teams", "players"]).optional(),
});
export type SignUpSettingsInput = z.infer<typeof SignUpSettingsSchema>;

function noDuplicateNames(names: string[], ctx: z.RefinementCtx, path: (index: number) => PropertyKey[]) {
  const seen = names.map((n) => n.trim().replace(/\s+/g, " ").toLowerCase());
  seen.forEach((n, i) => {
    if (seen.indexOf(n) !== i) ctx.addIssue({ code: "custom", path: path(i), message: "That name is on the list twice" });
  });
}

/**
 * Join the list for a random draw. A player signs themselves up (one name);
 * the scorekeeper can add several at once, e.g. pasted from Slack.
 */
export const RegisterPlayersSchema = z
  .object({
    names: z.array(playerName).min(1, "Add a name").max(MAX_PLAYERS),
    /** Added from the scorekeeper console: allowed after the deadline, logged as the scorekeeper. */
    byScorekeeper: z.boolean().optional(),
  })
  .superRefine((value, ctx) => noDuplicateNames(value.names, ctx, (i) => ["names", i]));
export type RegisterPlayersInput = z.infer<typeof RegisterPlayersSchema>;

export const WithdrawPlayerSchema = z.object({ actor });
export type WithdrawPlayerInput = z.infer<typeof WithdrawPlayerSchema>;

/**
 * Lock in a draw and start the tournament (scorekeeper only). The shuffle
 * happens on the scorekeeper's screen, so reshuffling is instant and the
 * reveal can be shown; the server checks it's a fair split of exactly the
 * players the scorekeeper saw (`expectedVersion`) before turning it into teams.
 */
export const DrawTeamsSchema = z.object({
  expectedVersion: z.number().int().min(1),
  /** Player ids, one array per team: pairs, plus one solo player when the count is odd. */
  teams: z
    .array(z.array(z.string().min(1)).min(1).max(PLAYERS_PER_TEAM))
    .min(MIN_TEAMS)
    .max(MAX_TEAMS),
  actor,
});
export type DrawTeamsInput = z.infer<typeof DrawTeamsSchema>;

export const CreateTournamentSchema = z
  .object({
    name: tournamentName,
    pin: z.string().regex(/^\d{4,8}$/, "PIN is 4–8 digits"),
    format: z.object({
      targetScore: z.number().int().min(3).max(20),
      legs: z.union([z.literal(1), z.literal(2)]),
    }),
    /** With sign-ups these are the teams the scorekeeper already knows, and may be none. */
    teams: z.array(CreateTeamSchema).max(MAX_TEAMS),
    /** Open sign-ups: teams register themselves through a shared link. Leave out to enter every team now. */
    registration: SignUpSettingsSchema.nullish(),
    /**
     * Random teams (`registration.entry: "players"`): the players the
     * scorekeeper already knows, on the list for the draw. Everyone else
     * signs up with the link.
     */
    players: z.array(playerName).max(MAX_PLAYERS).optional(),
    /**
     * Draw the fixtures and start playing right away. Defaults to yes without
     * sign-ups, no with them; with both, others join while it's played.
     */
    startNow: z.boolean().optional(),
  })
  .superRefine((value, ctx) => {
    const listed = value.players ?? [];
    if (value.registration?.entry === "players") {
      if (value.startNow) {
        ctx.addIssue({ code: "custom", path: ["startNow"], message: "Draw the teams before the tournament starts" });
      }
      if (value.teams.length) {
        ctx.addIssue({ code: "custom", path: ["teams"], message: "With random teams, add players instead" });
      }
      if (listed.length > value.registration.maxTeams * PLAYERS_PER_TEAM) {
        ctx.addIssue({
          code: "custom",
          path: ["registration", "maxTeams"],
          message: `You've already added ${listed.length} players`,
        });
      }
      noDuplicateNames(listed, ctx, (i) => ["players", i]);
      return;
    }
    if (listed.length) {
      ctx.addIssue({ code: "custom", path: ["players"], message: "Players are only listed for a random draw" });
    }
    const startNow = value.startNow ?? !value.registration;
    if (startNow && value.teams.length < MIN_TEAMS) {
      ctx.addIssue({
        code: "custom",
        path: ["teams"],
        message: value.registration ? "Add at least two teams to start playing now" : "Add at least two teams, or let others sign up with a link",
      });
    }
    if (value.registration && value.teams.length > value.registration.maxTeams) {
      ctx.addIssue({
        code: "custom",
        path: ["registration", "maxTeams"],
        message: `You've already added ${value.teams.length} teams`,
      });
    }
    // Compare the names teams will actually get, players' names included.
    const teamNames = resolveTeamNames(value.teams).map((n) => n.toLowerCase());
    teamNames.forEach((n, i) => {
      if (teamNames.indexOf(n) !== i) {
        ctx.addIssue({ code: "custom", path: ["teams", i, "name"], message: "Team names must be unique" });
      }
    });
    const players = value.teams.flatMap((t, ti) => t.members.map((m, mi) => ({ m: m.toLowerCase(), ti, mi })));
    players.forEach((p, i) => {
      const first = players.findIndex((q) => q.m === p.m);
      if (first !== i) {
        const sameTeam = players[first].ti === p.ti;
        ctx.addIssue({
          code: "custom",
          path: ["teams", p.ti, "members", p.mi],
          message: sameTeam ? "Player names on a team must be different" : "A player can only be on one team",
        });
      }
    });
  });
export type CreateTournamentInput = z.infer<typeof CreateTournamentSchema>;

/** What this browser may do in one tournament: scorekeeper (PIN) and/or the teams (or draw players) it signed up. */
export type SessionInfo = { isAdmin: boolean; teamIds: string[]; playerIds: string[] };

export type RegisteredTeam = { snapshot: TournamentSnapshot; teamId: string };
export type RegisteredPlayers = { snapshot: TournamentSnapshot; playerIds: string[] };

export type ApiErrorCode =
  | "validation"
  | "not_found"
  | "unauthorized"
  | "conflict"
  | "locked"
  | "rate_limited"
  | "internal";

/** `details.field` points a validation error at one form field, e.g. "members.1" or "name". */
export type ApiErrorBody = {
  error: { code: ApiErrorCode; message: string; details?: unknown };
};

export type TournamentChangedEvent = { slug: string; version: number };
export const tournamentChannel = (slug: string) => `tournament:${slug}`;
export const TOURNAMENT_CHANGED = "tournament.changed";
