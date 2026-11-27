/**
 * Seeds the Postgres database with the demo tournaments.
 *
 *   pnpm db:seed            # inserts demo tournaments that don't exist yet
 *   pnpm db:seed --reset    # deletes and re-creates them (fresh timestamps)
 */
import { drizzle } from "drizzle-orm/postgres-js";
import { inArray } from "drizzle-orm";
import postgres from "postgres";
import * as schema from "../src/server/db/schema";
import { PostgresTournamentRepository } from "../src/server/repositories/postgres-repository";
import { buildSeed, DEMO_SLUGS } from "../src/server/seed";

async function main() {
  const url = process.env.DATABASE_MIGRATION_URL ?? process.env.DATABASE_URL;
  if (!url) throw new Error("Set DATABASE_URL (see .env.example).");

  const client = postgres(url, { prepare: false, max: 1 });
  const db = drizzle(client, { schema });
  const repo = new PostgresTournamentRepository(db);

  if (process.argv.includes("--reset")) {
    await db.delete(schema.tournaments).where(inArray(schema.tournaments.slug, DEMO_SLUGS));
    console.log("Removed existing demo tournaments.");
  }

  for (const tournament of buildSeed()) {
    if (await repo.slugExists(tournament.tournament.slug)) {
      console.log(`• ${tournament.tournament.name} already exists — skipped`);
      continue;
    }
    await repo.create(tournament);
    console.log(`✓ ${tournament.tournament.name}`);
  }
  await client.end();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
