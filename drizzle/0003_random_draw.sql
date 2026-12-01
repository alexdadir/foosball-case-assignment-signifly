CREATE TABLE "players" (
	"id" uuid PRIMARY KEY NOT NULL,
	"tournament_id" uuid NOT NULL,
	"name" text NOT NULL,
	"seed" integer NOT NULL
);
--> statement-breakpoint
ALTER TABLE "tournaments" ADD COLUMN "registration_entry" text DEFAULT 'teams' NOT NULL;--> statement-breakpoint
ALTER TABLE "players" ADD CONSTRAINT "players_tournament_id_tournaments_id_fk" FOREIGN KEY ("tournament_id") REFERENCES "public"."tournaments"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "players_tournament_idx" ON "players" USING btree ("tournament_id");--> statement-breakpoint
-- Like every other table: no access through Supabase's public REST API (see 0001).
ALTER TABLE "players" ENABLE ROW LEVEL SECURITY;
