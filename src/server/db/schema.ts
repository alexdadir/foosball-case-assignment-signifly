import { index, integer, jsonb, pgTable, text, timestamp, uniqueIndex, uuid } from "drizzle-orm/pg-core";

export const tournaments = pgTable(
  "tournaments",
  {
    id: uuid("id").primaryKey(),
    slug: text("slug").notNull(),
    name: text("name").notNull(),
    status: text("status", { enum: ["registration", "active", "finished"] }).notNull().default("active"),
    targetScore: integer("target_score").notNull().default(10),
    legs: integer("legs").notNull().default(1),
    pointsForWin: integer("points_for_win").notNull().default(3),
    /** Sign-ups: `registration_max_teams` is null when the tournament never offered them. */
    registrationMaxTeams: integer("registration_max_teams"),
    registrationClosesAt: timestamp("registration_closes_at", { withTimezone: true }),
    pinHash: text("pin_hash").notNull(),
    version: integer("version").notNull().default(1),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("tournaments_slug_idx").on(t.slug)],
);

export const teams = pgTable(
  "teams",
  {
    id: uuid("id").primaryKey(),
    tournamentId: uuid("tournament_id")
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    shortName: text("short_name").notNull(),
    color: text("color").notNull(),
    members: jsonb("members").$type<string[]>().notNull(),
    seed: integer("seed").notNull(),
  },
  (t) => [index("teams_tournament_idx").on(t.tournamentId)],
);

export const matches = pgTable(
  "matches",
  {
    id: uuid("id").primaryKey(),
    tournamentId: uuid("tournament_id")
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    homeTeamId: uuid("home_team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    awayTeamId: uuid("away_team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    leg: integer("leg").notNull(),
    round: integer("round").notNull(),
    order: integer("order").notNull(),
    homeScore: integer("home_score"),
    awayScore: integer("away_score"),
    playedAt: timestamp("played_at", { withTimezone: true }),
    version: integer("version").notNull().default(1),
    editCount: integer("edit_count").notNull().default(0),
  },
  (t) => [index("matches_tournament_idx").on(t.tournamentId)],
);

export const auditEvents = pgTable(
  "audit_events",
  {
    id: uuid("id").primaryKey(),
    tournamentId: uuid("tournament_id")
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    matchId: uuid("match_id"),
    type: text("type", {
      enum: [
        "recorded",
        "corrected",
        "cleared",
        "renamed",
        "finished",
        "reopened",
        "removed",
        "registered",
        "updated",
        "withdrawn",
        "started",
        "opened",
      ],
    }).notNull(),
    before: jsonb("before"),
    after: jsonb("after"),
    reason: text("reason"),
    actor: text("actor"),
    device: text("device"),
    at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("audit_tournament_idx").on(t.tournamentId, t.at)],
);
