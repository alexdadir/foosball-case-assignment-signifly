"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type {
  RegisterTeamInput,
  SessionInfo,
  SignUpSettingsInput,
  UpdateTeamEntryInput,
} from "@/contracts";
import type { TournamentSnapshot } from "@/domain";
import { useToast } from "@/ui/toast";
import { ApiError, tournamentClient } from "../api/tournament-client";
import { queryKeys } from "./query-keys";

/**
 * Sign-up writes. Each response is the new snapshot, applied straight to the
 * cache (unless a newer one already arrived over realtime), so the list
 * updates on the device that made the change without waiting for the push.
 */
export function useSignUpMutations(slug: string) {
  const queryClient = useQueryClient();
  const toast = useToast();

  const apply = (snapshot: TournamentSnapshot) => {
    queryClient.setQueryData<TournamentSnapshot>(queryKeys.detail(slug), (current) =>
      current && current.tournament.version > snapshot.tournament.version ? current : snapshot,
    );
    void queryClient.invalidateQueries({ queryKey: queryKeys.history(slug) });
  };
  const setOwned = (update: (teamIds: string[]) => string[]) =>
    queryClient.setQueryData<SessionInfo>(queryKeys.session(slug), (session) =>
      session ? { ...session, teamIds: update(session.teamIds) } : session,
    );
  const fail = (fallback: string) => (error: unknown) => {
    toast.show({ tone: "error", message: error instanceof Error ? error.message : fallback });
    void queryClient.invalidateQueries({ queryKey: queryKeys.detail(slug), exact: true });
  };

  const register = useMutation({
    mutationFn: (input: RegisterTeamInput) => tournamentClient.registerTeam(slug, input),
    onSuccess: ({ snapshot, teamId }, input) => {
      apply(snapshot);
      if (!input.byScorekeeper) setOwned((ids) => [...ids.filter((id) => id !== teamId), teamId]);
    },
  });

  const update = useMutation({
    mutationFn: ({ teamId, ...input }: UpdateTeamEntryInput & { teamId: string }) =>
      tournamentClient.updateTeamEntry(slug, teamId, input),
    onSuccess: apply,
  });

  const withdraw = useMutation({
    mutationFn: ({ teamId, actor }: { teamId: string; actor?: string }) =>
      tournamentClient.withdrawTeam(slug, teamId, { actor }),
    onSuccess: (snapshot, { teamId }) => {
      apply(snapshot);
      setOwned((ids) => ids.filter((id) => id !== teamId));
    },
    onError: fail("Could not withdraw the team."),
  });

  const settings = useMutation({
    mutationFn: (input: SignUpSettingsInput) => tournamentClient.updateSignUps(slug, input),
    onSuccess: apply,
    onError: fail("Could not save the sign-up settings."),
  });

  return { register, update, withdraw, settings };
}

/** The form field a server validation error points at ("members.1", "name"), if any. */
export function errorField(error: unknown): string | undefined {
  if (!(error instanceof ApiError) || error.code !== "validation") return undefined;
  const details = error.details as { field?: unknown } | undefined;
  return typeof details?.field === "string" ? details.field : undefined;
}
