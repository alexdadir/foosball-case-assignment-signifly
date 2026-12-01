"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import type { SessionInfo } from "@/contracts";
import type { TournamentSnapshot, TournamentStatus } from "@/domain";
import { useToast } from "@/ui/toast";
import { tournamentClient } from "../api/tournament-client";
import { queryKeys } from "./query-keys";
import { useSignedName } from "./use-signed-name";

/**
 * What this browser may do here: scorekeeper (after the PIN) and/or the
 * teams it signed up. Server-rendered first, so the page never flashes.
 */
export function useSession(slug: string, initial: SessionInfo) {
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.session(slug),
    queryFn: () => tournamentClient.session(slug),
    initialData: initial,
    staleTime: 60_000,
  });
  const setSession = (value: SessionInfo) => queryClient.setQueryData(queryKeys.session(slug), value);

  const unlock = useMutation({
    mutationFn: (pin: string) => tournamentClient.unlock(slug, pin),
    onSuccess: setSession,
  });
  const lock = useMutation({
    mutationFn: () => tournamentClient.lock(slug),
    onSuccess: setSession,
  });

  return {
    isAdmin: query.data.isAdmin,
    teamIds: query.data.teamIds,
    // A session cached before random draws existed has no player list.
    playerIds: query.data.playerIds ?? [],
    unlock,
    lock,
  };
}

export type Session = ReturnType<typeof useSession>;

export function useStatusMutation(slug: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [actor] = useSignedName();
  return useMutation({
    mutationFn: ({ status, expectedVersion }: { status: TournamentStatus; expectedVersion: number }) =>
      tournamentClient.changeStatus(slug, { status, expectedVersion, actor: actor || undefined }),
    onMutate: () => queryClient.getQueryData<TournamentSnapshot>(queryKeys.detail(slug))?.tournament.status,
    onSuccess: (updated, _input, from) => {
      queryClient.setQueryData(queryKeys.detail(slug), updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.history(slug) });
      toast.show({ message: statusMessage(from, updated.tournament.status) });
    },
    onError: (error) => {
      toast.show({ tone: "error", message: error instanceof Error ? error.message : "Could not update." });
      void queryClient.invalidateQueries({ queryKey: queryKeys.detail(slug), exact: true });
    },
  });
}

function statusMessage(from: TournamentStatus | undefined, to: TournamentStatus) {
  if (to === "finished") return "Tournament finished — results locked";
  if (to === "registration") return "Sign-ups are open again";
  return from === "registration" ? "Sign-ups closed — the fixtures are drawn" : "Tournament reopened";
}

/**
 * Lock in a random draw: the teams are created, the fixtures drawn and the
 * tournament starts. A conflict means the list changed under the
 * scorekeeper; the fresh snapshot is fetched so they can draw again.
 */
export function useDrawTeams(slug: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [actor] = useSignedName();
  return useMutation({
    mutationFn: ({ teams, expectedVersion }: { teams: string[][]; expectedVersion: number }) =>
      tournamentClient.drawTeams(slug, { teams, expectedVersion, actor: actor || undefined }),
    onSuccess: (updated) => {
      queryClient.setQueryData(queryKeys.detail(slug), updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.history(slug) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.list });
      toast.show({ message: `${updated.teams.length} teams drawn. Game on!` });
    },
    onError: (error) => {
      toast.show({ tone: "error", message: error instanceof Error ? error.message : "Could not draw the teams." });
      void queryClient.invalidateQueries({ queryKey: queryKeys.detail(slug), exact: true });
    },
  });
}

export function useRemoveTeam(slug: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [actor] = useSignedName();
  return useMutation({
    mutationFn: ({
      teamId,
      expectedVersion,
      reason,
    }: {
      teamId: string;
      teamName: string;
      playedMatchesRemoved: number;
      expectedVersion: number;
      reason?: string;
    }) =>
      tournamentClient.removeTeam(slug, teamId, {
        expectedVersion,
        reason: reason || undefined,
        actor: actor || undefined,
      }),
    onSuccess: (updated, { teamName, playedMatchesRemoved }) => {
      queryClient.setQueryData(queryKeys.detail(slug), updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.history(slug) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.list });
      toast.show({
        message:
          playedMatchesRemoved > 0
            ? `${teamName} removed · ${playedMatchesRemoved} ${playedMatchesRemoved === 1 ? "result" : "results"} voided`
            : `${teamName} removed from the tournament`,
      });
    },
    onError: (error) => {
      toast.show({ tone: "error", message: error instanceof Error ? error.message : "Could not remove the team." });
      void queryClient.invalidateQueries({ queryKey: queryKeys.detail(slug), exact: true });
    },
  });
}

export function useDeleteTournament(slug: string) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ expectedVersion }: { expectedVersion: number; tournamentName: string }) =>
      tournamentClient.deleteTournament(slug, { expectedVersion }),
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: queryKeys.detail(slug), exact: true });
    },
    onSuccess: (_result, { tournamentName }) => {
      void queryClient.cancelQueries({ queryKey: queryKeys.detail(slug), exact: true });
      void queryClient.invalidateQueries({ queryKey: queryKeys.list });
      toast.show({ message: `${tournamentName} deleted` });
      router.replace("/tournaments");
      router.refresh();
    },
    onError: (error) => {
      toast.show({
        tone: "error",
        message: error instanceof Error ? error.message : "Could not delete the tournament.",
      });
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
