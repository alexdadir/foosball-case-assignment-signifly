import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { TOURNAMENT_CHANGED, tournamentChannel, type TournamentChangedEvent } from "@/contracts";
import type { ConnectionStatus } from "@/ui/live-dot";

export type Unsubscribe = () => void;

/**
 * Realtime port on the client. Transports only deliver "this tournament
 * changed (to version N)" — the query layer refetches the snapshot.
 */
export interface RealtimeTransport {
  subscribe(
    slug: string,
    onChange: (event: TournamentChangedEvent) => void,
    onStatus: (status: ConnectionStatus) => void,
  ): Unsubscribe;
}

/** Server-Sent Events against our own `/events` endpoint (local / zero-config). */
export class SseTransport implements RealtimeTransport {
  constructor(private readonly baseUrl = "/api") {}

  subscribe(slug: string, onChange: (e: TournamentChangedEvent) => void, onStatus: (s: ConnectionStatus) => void) {
    onStatus("connecting");
    const source = new EventSource(`${this.baseUrl}/tournaments/${slug}/events`);
    source.addEventListener("ready", () => onStatus("live"));
    source.addEventListener("changed", (message) => {
      onChange(JSON.parse((message as MessageEvent<string>).data) as TournamentChangedEvent);
    });
    // EventSource reconnects by itself; we only surface the state.
    source.onerror = () => onStatus(source.readyState === EventSource.CLOSED ? "offline" : "connecting");
    return () => source.close();
  }
}

/** Supabase Realtime Broadcast (production, works across serverless instances). */
export class SupabaseTransport implements RealtimeTransport {
  private client: SupabaseClient;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey, { auth: { persistSession: false } });
  }

  subscribe(slug: string, onChange: (e: TournamentChangedEvent) => void, onStatus: (s: ConnectionStatus) => void) {
    onStatus("connecting");
    const channel = this.client
      .channel(tournamentChannel(slug))
      .on("broadcast", { event: TOURNAMENT_CHANGED }, ({ payload }) => onChange(payload as TournamentChangedEvent))
      .subscribe((status) => {
        if (status === "SUBSCRIBED") onStatus("live");
        else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") onStatus("offline");
        else if (status === "CLOSED") onStatus("offline");
      });
    return () => {
      void this.client.removeChannel(channel);
    };
  }
}

let transport: RealtimeTransport | undefined;

export function getRealtimeTransport(): RealtimeTransport {
  if (transport) return transport;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  transport = url && key ? new SupabaseTransport(url, key) : new SseTransport();
  return transport;
}
