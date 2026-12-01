"use client";

import { useCallback, useState } from "react";
import { drawTeams } from "@/domain";
import { cryptoRandom, type DrawPlayer } from "./draw-board";

type DrawState = {
  basis: string | null;
  round: number;
  teams: DrawPlayer[][];
  /** The last draw was redone by itself because the list changed while it was shown. */
  redrawn: boolean;
};

/**
 * A draw that's only a preview until it's locked in: shuffle as often as you
 * like. While `active`, it redraws by itself whenever the list changes (a
 * player signs up or leaves while you look), so what you lock in always
 * covers exactly the players on the list.
 */
export function useDraw(players: DrawPlayer[], active: boolean) {
  const basis = active ? players.map((p) => p.id).sort().join("|") : null;
  const [draw, setDraw] = useState<DrawState>({ basis: null, round: 0, teams: [], redrawn: false });

  // Adjusting state during render (React's "storing info from previous renders" pattern).
  if (draw.basis !== basis) {
    setDraw({
      basis,
      round: draw.round + 1,
      teams: basis ? drawTeams(players, cryptoRandom) : [],
      redrawn: draw.basis !== null && basis !== null,
    });
  }

  const shuffle = useCallback(
    () => setDraw((d) => ({ ...d, round: d.round + 1, teams: drawTeams(players, cryptoRandom), redrawn: false })),
    [players],
  );

  return { teams: draw.teams, round: draw.round, redrawn: draw.redrawn, shuffle };
}
