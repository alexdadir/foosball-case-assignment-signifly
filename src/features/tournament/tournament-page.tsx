"use client";

import { useEffect, useRef } from "react";
import { useSession } from "@/client/hooks/use-admin";
import type { PlayerChoice } from "@/client/hooks/use-player";
import { useCachedSnapshot } from "@/client/hooks/use-tournament";
import type { SessionInfo } from "@/contracts";
import { signUpState, type TournamentSnapshot, type TournamentStatus } from "@/domain";
import { useNow } from "@/ui/relative-time";
import { useToast } from "@/ui/toast";
import { RegistrationConsole } from "../registration/registration-console";
import { SignUpApp } from "../registration/sign-up-app";
import { TournamentApp } from "./tournament-app";

/**
 * One address per tournament, whatever phase it is in: the sign-up page (or
 * the scorekeeper's sign-up console) while teams register, the dashboard
 * once the fixtures are drawn. Switches live when the scorekeeper starts the
 * tournament, so a phone left open on the sign-up page lands on its first
 * match. While it's played, the sign-up link still opens the form as long as
 * sign-ups are open and this browser hasn't signed a team up; once it has,
 * the same page becomes the dashboard.
 */
export function TournamentPage({
  initialSnapshot,
  mode,
  initialSession,
  initialPlayer = null,
  showDemoHint = false,
  intent = "view",
}: {
  initialSnapshot: TournamentSnapshot;
  mode: "public" | "admin";
  initialSession: SessionInfo;
  initialPlayer?: PlayerChoice;
  showDemoHint?: boolean;
  /** "join": opened from a sign-up link. */
  intent?: "view" | "join";
}) {
  const snapshot = useCachedSnapshot(initialSnapshot.tournament.slug, initialSnapshot);
  const session = useSession(initialSnapshot.tournament.slug, initialSession);
  const now = useNow(15_000, snapshot.tournament.registration?.closesAt);
  const status = snapshot.tournament.status;
  const signUpsOpen = signUpState(snapshot.tournament, snapshot.teams.length, new Date(now)).open;
  const hasTeam = snapshot.teams.some((t) => session.teamIds.includes(t.id));
  const lateJoin = mode === "public" && intent === "join" && status === "active" && signUpsOpen && !hasTeam;
  usePhaseAnnouncement(status, mode === "public", intent, signUpsOpen);

  if (lateJoin) {
    return <SignUpApp initialSnapshot={snapshot} initialSession={initialSession} initialPlayer={initialPlayer} />;
  }
  if (status === "registration") {
    return mode === "admin" ? (
      <RegistrationConsole initialSnapshot={snapshot} initialSession={initialSession} showDemoHint={showDemoHint} />
    ) : (
      <SignUpApp initialSnapshot={snapshot} initialSession={initialSession} initialPlayer={initialPlayer} />
    );
  }
  return (
    <TournamentApp
      initialSnapshot={snapshot}
      mode={mode}
      initialSession={initialSession}
      initialPlayer={initialPlayer}
      showDemoHint={showDemoHint}
    />
  );
}

/** Tells players what just happened when the page changes under them, or when a sign-up link came too late. */
function usePhaseAnnouncement(status: TournamentStatus, enabled: boolean, intent: "view" | "join", signUpsOpen: boolean) {
  const toast = useToast();
  const previous = useRef<TournamentStatus | null>(null);
  useEffect(() => {
    const before = previous.current;
    previous.current = status;
    if (!enabled) return;
    if (before === null && intent === "join" && status !== "registration" && !signUpsOpen) {
      toast.show({ message: "Sign-ups have closed. Here's how the tournament is going.", duration: 7000 });
    } else if (before === "registration" && status === "active") {
      toast.show({ message: "The fixtures are out. Good luck!", duration: 7000 });
    }
  }, [status, enabled, intent, signUpsOpen, toast]);
}
