"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { Match, MatchResult, TournamentSnapshot, TournamentStatus } from "@/domain";
import { useToast } from "@/ui/toast";
import { ApiError, tournamentClient } from "../api/tournament-client";
import { queryKeys } from "./query-keys";
import { useScorekeeperName } from "./use-scorekeeper";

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

type RecordVars = { match: Match; homeScore: number; awayScore: number; reason?: string };
type ClearVars = { match: Match; reason?: string };

/**
 * Score mutations with optimistic UI, conflict handling and a 10-second undo.
 * The server stays the authority: on success we replace the cache with the
 * snapshot it returns; on failure we roll back.
 */
export function useResultMutations(slug: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [actor] = useScorekeeperName();
  const key = queryKeys.detail(slug);

  const snapshot = () => queryClient.getQueryData<TournamentSnapshot>(key);

  function patchMatch(matchId: string, result: MatchResult | null) {
    const previous = snapshot();
    if (!previous) return previous;
    queryClient.setQueryData<TournamentSnapshot>(key, {
      ...previous,
      matches: previous.matches.map((m) => (m.id === matchId ? { ...m, result } : m)),
    });
    return previous;
  }

  function onFailure(error: unknown, previous: TournamentSnapshot | undefined) {
    if (previous) queryClient.setQueryData(key, previous);
    const conflict = error instanceof ApiError && error.code === "conflict";
    toast.show({
      tone: "error",
      duration: 7000,
      message: conflict
        ? "Someone else just updated this match. We loaded the latest result — please review it."
        : error instanceof Error
          ? error.message
          : "Could not save the result.",
    });
    void queryClient.invalidateQueries({ queryKey: key, exact: true });
  }

  function settle(updated: TournamentSnapshot) {
    queryClient.setQueryData(key, updated);
    void queryClient.invalidateQueries({ queryKey: queryKeys.history(slug) });
  }

  function describe(updated: TournamentSnapshot, matchId: string) {
    const match = updated.matches.find((m) => m.id === matchId);
    const home = updated.teams.find((t) => t.id === match?.homeTeamId);
    const away = updated.teams.find((t) => t.id === match?.awayTeamId);
    if (!match?.result || !home || !away) return "Result cleared";
    return `Saved · ${home.name} ${match.result.homeScore}–${match.result.awayScore} ${away.name}`;
  }

  /** Puts a match back exactly as it was before `updated` was applied. */
  function undo(updated: TournamentSnapshot, matchId: string, before: MatchResult | null) {
    const match = updated.matches.find((m) => m.id === matchId);
    if (!match) return;
    const request = before
      ? tournamentClient.recordResult(slug, matchId, {
          homeScore: before.homeScore,
          awayScore: before.awayScore,
          expectedVersion: match.version,
          reason: "Undo",
          actor: actor || undefined,
        })
      : tournamentClient.clearResult(slug, matchId, {
          expectedVersion: match.version,
          reason: "Undo",
          actor: actor || undefined,
        });
    const previous = patchMatch(matchId, before);
    request.then(
      (restored) => {
        settle(restored);
        toast.show({ message: "Undone" });
      },
      (error) => onFailure(error, previous),
    );
  }

  const record = useMutation({
    mutationFn: ({ match, homeScore, awayScore, reason }: RecordVars) =>
      tournamentClient.recordResult(slug, match.id, {
        homeScore,
        awayScore,
        expectedVersion: match.version,
        reason: reason || undefined,
        actor: actor || undefined,
      }),
    onMutate: async ({ match, homeScore, awayScore }) => {
      await queryClient.cancelQueries({ queryKey: key, exact: true });
      const playedAt = match.result?.playedAt ?? new Date().toISOString();
      return { previous: patchMatch(match.id, { homeScore, awayScore, playedAt }) };
    },
    onError: (error, _vars, context) => onFailure(error, context?.previous),
    onSuccess: (updated, { match }) => {
      settle(updated);
      toast.show({
        message: describe(updated, match.id),
        duration: 10_000,
        action: { label: "Undo", onClick: () => undo(updated, match.id, match.result) },
      });
    },
  });

  const clear = useMutation({
    mutationFn: ({ match, reason }: ClearVars) =>
      tournamentClient.clearResult(slug, match.id, {
        expectedVersion: match.version,
        reason: reason || undefined,
        actor: actor || undefined,
      }),
    onMutate: async ({ match }) => {
      await queryClient.cancelQueries({ queryKey: key, exact: true });
      return { previous: patchMatch(match.id, null) };
    },
    onError: (error, _vars, context) => onFailure(error, context?.previous),
    onSuccess: (updated, { match }) => {
      settle(updated);
      toast.show({
        message: "Result cleared",
        duration: 10_000,
        action: { label: "Undo", onClick: () => undo(updated, match.id, match.result) },
      });
    },
  });

  return { record, clear };
}

export function useStatusMutation(slug: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  const [actor] = useScorekeeperName();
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
