"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { TournamentStatus } from "@/domain";
import { useToast } from "@/ui/toast";
import { tournamentClient } from "../api/tournament-client";
import { queryKeys } from "./query-keys";
import { useSignedName } from "./use-signed-name";

export function useAdminSession(slug: string, initialIsAdmin: boolean) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.session(slug),
    queryFn: () => tournamentClient.session(slug),
    initialData: { isAdmin: initialIsAdmin },
    staleTime: 60_000,
  });
  const setSession = (value: { isAdmin: boolean }) => queryClient.setQueryData(queryKeys.session(slug), value);

  const unlock = useMutation({
    mutationFn: (pin: string) => tournamentClient.unlock(slug, pin),
    onSuccess: setSession,
  });
  const lock = useMutation({
    mutationFn: () => tournamentClient.lock(slug),
    onSuccess: setSession,
  });

  return { isAdmin: query.data.isAdmin, unlock, lock };
}

export function useStatusMutation(slug: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [actor] = useSignedName();
  return useMutation({
    mutationFn: ({ status, expectedVersion }: { status: TournamentStatus; expectedVersion: number }) =>
      tournamentClient.changeStatus(slug, { status, expectedVersion, actor: actor || undefined }),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.detail(slug), updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.history(slug) });
      toast.show({
        message: updated.tournament.status === "finished" ? "Tournament finished — results locked" : "Tournament reopened",
      });
    },
    onError: (error) => {
      toast.show({ tone: "error", message: error instanceof Error ? error.message : "Could not update." });
      void queryClient.invalidateQueries({ queryKey: queryKeys.detail(slug), exact: true });
    },
  });
}

export function useHistory(slug: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.history(slug),
    queryFn: () => tournamentClient.history(slug),
    enabled,
    staleTime: 10_000,
  });
}
