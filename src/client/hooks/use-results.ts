"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { Match, MatchResult, TournamentSnapshot } from "@/domain";
import { useToast } from "@/ui/toast";
import { ApiError, tournamentClient } from "../api/tournament-client";
import { queryKeys } from "./query-keys";

type Signed = { actor: string; reason?: string };
type RecordVars = Signed & { match: Match; homeScore: number; awayScore: number };
type ClearVars = Signed & { match: Match; reason: string };

/**
 * Entering, changing and removing scores — open to everyone, never silent.
 * Optimistic UI with a 10-second undo. The server stays the authority: on
 * success we replace the cache with the snapshot it returns; on failure we
 * roll back.
 */
export function useResultMutations(slug: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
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
        ? "Someone else just changed this match. We loaded the latest score — have another look."
        : error instanceof Error
          ? error.message
          : "Could not save the score.",
    });
    void queryClient.invalidateQueries({ queryKey: key, exact: true });
  }

  function settle(updated: TournamentSnapshot) {
    queryClient.setQueryData(key, updated);
    void queryClient.invalidateQueries({ queryKey: queryKeys.history(slug) });
  }

  function describe(updated: TournamentSnapshot, matchId: string, edited: boolean) {
    const match = updated.matches.find((m) => m.id === matchId);
    const home = updated.teams.find((t) => t.id === match?.homeTeamId);
    const away = updated.teams.find((t) => t.id === match?.awayTeamId);
    if (!match?.result || !home || !away) return "Result removed";
    return `${edited ? "Edited" : "Saved"} · ${home.name} ${match.result.homeScore}–${match.result.awayScore} ${away.name}`;
  }

  /** Puts a match back exactly as it was before `updated` was applied, signed by the same person. */
  function undo(updated: TournamentSnapshot, matchId: string, before: MatchResult | null, actor: string) {
    const match = updated.matches.find((m) => m.id === matchId);
    if (!match) return;
    const request = before
      ? tournamentClient.recordResult(slug, matchId, {
          homeScore: before.homeScore,
          awayScore: before.awayScore,
          expectedVersion: match.version,
          reason: "Undo",
          actor,
        })
      : tournamentClient.clearResult(slug, matchId, { expectedVersion: match.version, reason: "Undo", actor });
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
    mutationFn: ({ match, homeScore, awayScore, reason, actor }: RecordVars) =>
      tournamentClient.recordResult(slug, match.id, {
        homeScore,
        awayScore,
        expectedVersion: match.version,
        reason: reason || undefined,
        actor,
      }),
    onMutate: async ({ match, homeScore, awayScore }) => {
      await queryClient.cancelQueries({ queryKey: key, exact: true });
      const playedAt = match.result?.playedAt ?? new Date().toISOString();
      return { previous: patchMatch(match.id, { homeScore, awayScore, playedAt }) };
    },
    onError: (error, _vars, context) => onFailure(error, context?.previous),
    onSuccess: (updated, { match, actor }) => {
      settle(updated);
      toast.show({
        message: describe(updated, match.id, Boolean(match.result)),
        duration: 10_000,
        action: { label: "Undo", onClick: () => undo(updated, match.id, match.result, actor) },
      });
    },
  });

  const clear = useMutation({
    mutationFn: ({ match, reason, actor }: ClearVars) =>
      tournamentClient.clearResult(slug, match.id, { expectedVersion: match.version, reason, actor }),
    onMutate: async ({ match }) => {
      await queryClient.cancelQueries({ queryKey: key, exact: true });
      return { previous: patchMatch(match.id, null) };
    },
    onError: (error, _vars, context) => onFailure(error, context?.previous),
    onSuccess: (updated, { match, actor }) => {
      settle(updated);
      toast.show({
        message: "Result removed",
        duration: 10_000,
        action: { label: "Undo", onClick: () => undo(updated, match.id, match.result, actor) },
      });
    },
  });

  return { record, clear };
}
