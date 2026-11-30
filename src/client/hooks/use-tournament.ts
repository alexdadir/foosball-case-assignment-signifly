"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import type { TournamentSnapshot } from "@/domain";
import type { ConnectionStatus } from "@/ui/live-dot";
import { tournamentClient } from "../api/tournament-client";
import { getRealtimeTransport } from "../realtime/transport";
import { queryKeys } from "./query-keys";

/** While the push channel is down, fall back to polling so screens never go stale. */
const FALLBACK_POLL_MS = 15_000;

/**
 * Live tournament snapshot: server-rendered first paint (`initialData`),
 * then kept fresh by realtime "changed" events → refetch, with polling as a
 * safety net and a full resync whenever the connection comes back.
 */
export function useTournament(slug: string, initialData: TournamentSnapshot) {
  const queryClient = useQueryClient();
  const [connection, setConnection] = useState<ConnectionStatus>("connecting");
  const previous = useRef<ConnectionStatus>("connecting");

  const query = useQuery({
    queryKey: queryKeys.detail(slug),
    queryFn: () => tournamentClient.get(slug),
    initialData,
    initialDataUpdatedAt: Date.now,
    staleTime: 5_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
    refetchInterval: connection === "live" ? false : FALLBACK_POLL_MS,
  });

  useEffect(() => {
    const refresh = () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.detail(slug), exact: true });
      void queryClient.invalidateQueries({ queryKey: queryKeys.history(slug) });
    };
    return getRealtimeTransport().subscribe(
      slug,
      (event) => {
        const current = queryClient.getQueryData<TournamentSnapshot>(queryKeys.detail(slug));
        if (!current || event.version > current.tournament.version) refresh();
      },
      (status) => {
        // Whenever we (re)connect we may have missed events — while the page
        // was loading, or during a drop — so resync once.
        if (status === "live" && previous.current !== "live") refresh();
        previous.current = status;
        setConnection(status);
      },
    );
  }, [slug, queryClient]);

  return {
    snapshot: query.data,
    connection,
    updatedAt: query.dataUpdatedAt,
    isFetching: query.isFetching,
  };
}

/**
 * The same cached snapshot, read-only: no fetching, no realtime subscription.
 * For a parent that only needs to know which phase to render while the child
 * it renders (which calls `useTournament`) keeps the data live.
 */
export function useCachedSnapshot(slug: string, initialData: TournamentSnapshot) {
  return useQuery({
    queryKey: queryKeys.detail(slug),
    queryFn: () => tournamentClient.get(slug),
    initialData,
    enabled: false,
  }).data;
}
