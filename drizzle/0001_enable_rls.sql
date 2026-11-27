-- Lock the tables away from Supabase's auto-generated REST API.
-- RLS on + no policies = the public anon key can neither read nor write.
-- The app connects as the database owner through DATABASE_URL, which
-- bypasses RLS, so every change goes through our validated, audited API.
ALTER TABLE "tournaments" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "teams" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "matches" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "audit_events" ENABLE ROW LEVEL SECURITY;
