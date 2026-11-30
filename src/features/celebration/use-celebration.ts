"use client";

import { useState } from "react";
import type { Match, TournamentSnapshot } from "@/domain";
import { buildCelebration, isCurrent, type Celebration, type Report } from "./celebration";

/**
 * Holds the celebration for the report that just saved. The moment retires
 * by itself the instant the match changes underneath it — an undo from the
 * toast, or someone else's correction — so it never cheers a stale score.
 */
export function useCelebration(matches: Match[]) {
  const [celebration, setCelebration] = useState<Celebration | null>(null);
  return {
    active: celebration && isCurrent(celebration, matches) ? celebration : null,
    /** Call with the server's snapshot once a report has saved. */
    celebrate: (saved: TournamentSnapshot, report: Report) => setCelebration(buildCelebration(saved, report)),
    dismiss: () => setCelebration(null),
  };
}
