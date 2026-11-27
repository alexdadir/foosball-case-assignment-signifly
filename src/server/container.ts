import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./db/schema";
import { InProcessPublisher, SupabasePublisher, type RealtimePublisher } from "./realtime/publisher";
import { MemoryTournamentRepository } from "./repositories/memory-repository";
import { PostgresTournamentRepository } from "./repositories/postgres-repository";
import type { TournamentRepository } from "./repositories/tournament-repository";
import { buildSeed } from "./seed";
import { createTournamentService, type TournamentService } from "./tournament-service";

/**
 * Composition root — the only place that knows which adapters are in use.
 *
 *   DATABASE_URL set              → Postgres (Supabase) repository
 *   otherwise                     → seeded in-memory repository
 *   NEXT_PUBLIC_SUPABASE_URL+key  → Supabase Realtime broadcast
 *   otherwise                     → in-process emitter + SSE endpoint
 */
type Container = {
  service: TournamentService;
  publisher: RealtimePublisher;
  storage: "postgres" | "memory";
  realtime: "supabase" | "sse";
  /** Present only with the in-process publisher; backs the SSE endpoint. */
  subscribe?: InProcessPublisher["subscribe"];
};

const globalRef = globalThis as typeof globalThis & { __foosball?: Container };

export function container(): Container {
  return (globalRef.__foosball ??= build());
}

function build(): Container {
  const databaseUrl = process.env.DATABASE_URL;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const repo: TournamentRepository = databaseUrl
    ? new PostgresTournamentRepository(
        // `prepare: false` keeps us compatible with Supabase's transaction pooler.
        drizzle(postgres(databaseUrl, { prepare: false, max: 5 }), { schema }),
      )
    : new MemoryTournamentRepository(buildSeed());

  const publisher: RealtimePublisher =
    supabaseUrl && supabaseKey ? new SupabasePublisher(supabaseUrl, supabaseKey) : new InProcessPublisher();

  return {
    service: createTournamentService({ repo, publisher }),
    publisher,
    storage: databaseUrl ? "postgres" : "memory",
    realtime: publisher instanceof InProcessPublisher ? "sse" : "supabase",
    subscribe: publisher instanceof InProcessPublisher ? publisher.subscribe.bind(publisher) : undefined,
  };
}
