"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { TournamentSnapshot } from "@/domain";
import { useToast } from "@/ui/toast";
import { tournamentClient } from "../api/tournament-client";
import { queryKeys } from "./query-keys";

/** Name a team, or pass an empty name to go back to its players' names. Signed like a score change. */
export function useRenameTeam(slug: string) {
  const queryClient = useQueryClient();
  const toast = useToast();
  return useMutation({
    mutationFn: ({ teamId, name, actor }: { teamId: string; name: string; actor: string }) =>
      tournamentClient.renameTeam(slug, teamId, { name, actor }),
    onSuccess: (updated: TournamentSnapshot, { teamId }) => {
      queryClient.setQueryData(queryKeys.detail(slug), updated);
      void queryClient.invalidateQueries({ queryKey: queryKeys.history(slug) });
      const team = updated.teams.find((t) => t.id === teamId);
      if (team) toast.show({ message: `Your team is now called ${team.name}` });
    },
    onError: (error) => {
      toast.show({ tone: "error", message: error instanceof Error ? error.message : "Could not rename the team." });
    },
  });
}
