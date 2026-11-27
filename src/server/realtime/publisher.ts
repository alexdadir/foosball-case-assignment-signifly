import { EventEmitter } from "node:events";
import { createClient } from "@supabase/supabase-js";
import { TOURNAMENT_CHANGED, tournamentChannel, type TournamentChangedEvent } from "@/contracts";

/** Realtime port: "tell every open screen that this tournament changed". */
export interface RealtimePublisher {
  publish(event: TournamentChangedEvent): Promise<void>;
}

/**
 * In-process fan-out used with the SSE endpoint. Fine for local development
 * and a single long-lived server; serverless deployments use Supabase.
 */
export class InProcessPublisher implements RealtimePublisher {
  readonly emitter = new EventEmitter().setMaxListeners(0);

  async publish(event: TournamentChangedEvent) {
    this.emitter.emit(tournamentChannel(event.slug), event);
  }

  subscribe(slug: string, listener: (event: TournamentChangedEvent) => void) {
    const channel = tournamentChannel(slug);
    this.emitter.on(channel, listener);
    return () => this.emitter.off(channel, listener);
  }
}

/** Supabase Realtime Broadcast over its REST endpoint — no socket needed server-side. */
export class SupabasePublisher implements RealtimePublisher {
  private client;

  constructor(url: string, key: string) {
    this.client = createClient(url, key, { auth: { persistSession: false } });
  }

  async publish(event: TournamentChangedEvent) {
    const channel = this.client.channel(tournamentChannel(event.slug));
    try {
      await channel.httpSend(TOURNAMENT_CHANGED, event);
    } catch (error) {
      // Realtime is an optimisation: clients fall back to polling, so never fail the write.
      console.error("[realtime] broadcast failed", error);
    } finally {
      await this.client.removeChannel(channel);
    }
  }
}
