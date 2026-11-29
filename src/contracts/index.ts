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
 *   GET    /api/tournaments/:slug/history                     → AuditEvent[]
 *   PUT    /api/tournaments/:slug/matches/:id/result  RecordResult → TournamentSnapshot   (anyone, signed)
 *   DELETE /api/tournaments/:slug/matches/:id/result  ClearResult  → TournamentSnapshot   (anyone, signed)
 *   PUT    /api/tournaments/:slug/teams/:id      RenameTeam   → TournamentSnapshot   (anyone, signed)
 *   POST   /api/tournaments/:slug/status     ChangeStatus     → TournamentSnapshot   (scorekeeper PIN)
 *   GET    /api/tournaments/:slug/session                     → { isAdmin }
 *   POST   /api/tournaments/:slug/session    Unlock           → { isAdmin: true }
 *   DELETE /api/tournaments/:slug/session                     → { isAdmin: false }
 *
 * Realtime: a "tournament.changed" event `{ slug, version }` on channel
 * `tournament:<slug>`. It carries no data — clients refetch the snapshot — so
 * a spoofed event can never change a score.
 */
import { z } from "zod";
import { resolveTeamNames } from "@/domain/teams";

export const MAX_TEAMS = 8;
export const MIN_TEAMS = 2;

const tournamentName = z.string().trim().min(1, "Required").max(60, "Keep it under 60 characters");
const actor = z.string().trim().max(40).optional();
/** Score changes are open to everyone, but never anonymous. */
const signedBy = z.string().trim().min(1, "Add your name").max(40, "Keep it under 40 characters");
const reason = z.string().trim().max(140);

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

export const ClearResultSchema = z.object({
  expectedVersion: z.number().int().min(1),
  reason: reason.min(1, "Say why you're removing it"),
  actor: signedBy,
});
export type ClearResultInput = z.infer<typeof ClearResultSchema>;

export const ChangeStatusSchema = z.object({
  status: z.enum(["active", "finished"]),
  expectedVersion: z.number().int().min(1),
  actor,
});
export type ChangeStatusInput = z.infer<typeof ChangeStatusSchema>;

export const UnlockSchema = z.object({
  pin: z.string().regex(/^\d{4,8}$/, "PIN is 4–8 digits"),
});

export const CreateTeamSchema = z.object({
  /** Optional: a team without a name is called after its players ("Alex & Signe"). */
  name: z.string().trim().max(40, "Keep it under 40 characters"),
  members: z.array(z.string().trim().min(1).max(40)).min(1, "Add at least one player").max(2),
  color: z.enum(["green", "yellow", "orange", "coral", "pink", "lavender", "sky", "mint"]),
});

export const CreateTournamentSchema = z
  .object({
    name: tournamentName,
    pin: z.string().regex(/^\d{4,8}$/, "PIN is 4–8 digits"),
    format: z.object({
      targetScore: z.number().int().min(3).max(20),
      legs: z.union([z.literal(1), z.literal(2)]),
    }),
    teams: z.array(CreateTeamSchema).min(MIN_TEAMS).max(MAX_TEAMS),
  })
  .superRefine((value, ctx) => {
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

export type ApiErrorCode =
  | "validation"
  | "not_found"
  | "unauthorized"
  | "conflict"
  | "locked"
  | "rate_limited"
  | "internal";

export type ApiErrorBody = {
  error: { code: ApiErrorCode; message: string; details?: unknown };
};

export type TournamentChangedEvent = { slug: string; version: number };
export const tournamentChannel = (slug: string) => `tournament:${slug}`;
export const TOURNAMENT_CHANGED = "tournament.changed";
