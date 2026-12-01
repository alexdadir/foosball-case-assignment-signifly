import "server-only";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./db/schema";
import { InProcessPublisher, SupabasePublisher, type RealtimePublisher } from "./realtime/publisher";
import { MemoryTournamentRepository, seedMemoryStore, type MemoryStore } from "./repositories/memory-repository";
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

type Db = ConstructorParameters<typeof PostgresTournamentRepository>[0];

/**
 * What has to outlive a hot reload: the data (in-memory store or database
 * pool) and the realtime channel that open screens are subscribed to. These
 * are kept on globalThis. Everything with rules in it — the service and the
 * repository wrappers — is rebuilt from the current code on every call
 * (cheap), so edits apply without restarting the dev server.
 *
 * Bump the key when the shape of the stored data changes, so a running dev
 * server reseeds instead of serving data in the old shape.
 */
type Shared = Pick<Container, "publisher" | "realtime" | "subscribe"> & {
  memory: MemoryStore | null;
  db: Db | null;
};
const SHARED_KEY = "__foosball_shared_v4";
const globalRef = globalThis as typeof globalThis & { [SHARED_KEY]?: Shared };

export function container(): Container {
  const shared = (globalRef[SHARED_KEY] ??= connect());
  const repo: TournamentRepository = shared.db
    ? new PostgresTournamentRepository(shared.db)
    : new MemoryTournamentRepository(shared.memory!);
  return {
    service: createTournamentService({ repo, publisher: shared.publisher }),
    publisher: shared.publisher,
    storage: shared.db ? "postgres" : "memory",
    realtime: shared.realtime,
    subscribe: shared.subscribe,
  };
}

function connect(): Shared {
  const databaseUrl = process.env.DATABASE_URL;
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  // Decided once, here: route handlers are bundled separately, so an
  // `instanceof` check on a shared object can fail in another bundle.
  const inProcess = supabaseUrl && supabaseKey ? null : new InProcessPublisher();
  return {
    // `prepare: false` keeps us compatible with Supabase's transaction pooler.
    db: databaseUrl ? drizzle(postgres(databaseUrl, { prepare: false, max: 5 }), { schema }) : null,
    memory: databaseUrl ? null : seedMemoryStore(buildSeed()),
    publisher: inProcess ?? new SupabasePublisher(supabaseUrl!, supabaseKey!),
    realtime: inProcess ? "sse" : "supabase",
    subscribe: inProcess ? inProcess.subscribe.bind(inProcess) : undefined,
  };
}
