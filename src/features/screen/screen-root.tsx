"use client";

import { useCachedSnapshot } from "@/client/hooks/use-tournament";
import type { TournamentSnapshot } from "@/domain";
import { ScreenLobby } from "../registration/screen-lobby";
import { ScreenApp } from "./screen-app";

/** The TV shows the sign-up poster until the fixtures are drawn, then the scoreboard, without a reload. */
export function ScreenRoot({ initialSnapshot }: { initialSnapshot: TournamentSnapshot }) {
  const snapshot = useCachedSnapshot(initialSnapshot.tournament.slug, initialSnapshot);
  return snapshot.tournament.status === "registration" ? (
    <ScreenLobby initialSnapshot={snapshot} />
  ) : (
    <ScreenApp initialSnapshot={snapshot} />
  );
}
