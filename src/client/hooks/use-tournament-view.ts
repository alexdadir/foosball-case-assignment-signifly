"use client";

import { useMemo } from "react";
import {
  buildMatrix,
  computeStandings,
  hasClinched,
  latestResult,
  nextMatch,
  progress,
  rankMovement,
  teamById,
  type TournamentSnapshot,
} from "@/domain";

/** Every view is derived from the one snapshot with the same pure domain functions. */
export function useTournamentView(snapshot: TournamentSnapshot) {
  return useMemo(() => {
    const { tournament, teams, matches, players } = snapshot;
    const standings = computeStandings(teams, matches, tournament.format);
    const next = tournament.status === "active" ? nextMatch(matches) : null;
    return {
      tournament,
      teams,
      matches,
      players,
      teamsById: teamById(teams),
      standings,
      movement: rankMovement(teams, matches, tournament.format),
      matrix: buildMatrix(teams, matches, tournament.format.legs, next?.id ?? null),
      next,
      latest: latestResult(matches),
      progress: progress(matches),
      clinched: hasClinched(standings, matches, tournament.format),
      isFinished: tournament.status === "finished",
    };
  }, [snapshot]);
}

export type TournamentView = ReturnType<typeof useTournamentView>;
