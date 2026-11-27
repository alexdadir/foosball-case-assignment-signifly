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

/**
 * The container lives on globalThis so in-memory data survives hot reloads.
 * Bump the key when the shape of that data changes, so a running dev server
 * reseeds instead of serving objects from the previous shape.
 */
const STORE_KEY = "__foosball_v3";
const globalRef = globalThis as typeof globalThis & { [STORE_KEY]?: Container };

export function container(): Container {
  return (globalRef[STORE_KEY] ??= build());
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
