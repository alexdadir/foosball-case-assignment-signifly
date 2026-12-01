"use client";

import { useEffect, useRef } from "react";
import { useSession } from "@/client/hooks/use-admin";
import { usePlayer, type PlayerChoice } from "@/client/hooks/use-player";
import { useSignedName } from "@/client/hooks/use-signed-name";
import { useCachedSnapshot } from "@/client/hooks/use-tournament";
import type { SessionInfo } from "@/contracts";
import {
  drawsTeams,
  entrantCount,
  findSignedUpPlayer,
  signUpState,
  type Team,
  type TournamentSnapshot,
  type TournamentStatus,
} from "@/domain";
import { useNow } from "@/ui/relative-time";
import { useToast } from "@/ui/toast";
import { DrawConsole } from "../draw/draw-console";
import { PlayerSignUpApp } from "../draw/player-sign-up-app";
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
 * the same page becomes the dashboard. With random teams, the sign-up page
 * takes single players until the draw, and a phone that signed up lands on
 * the scoreboard already knowing which drawn team it's on.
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
  const signUpsOpen = signUpState(snapshot.tournament, entrantCount(snapshot), new Date(now)).open;
  const hasTeam = snapshot.teams.some((t) => session.teamIds.includes(t.id));
  const lateJoin = mode === "public" && intent === "join" && status === "active" && signUpsOpen && !hasTeam;
  const drawnTeam = useDrawnTeam(snapshot, initialPlayer, mode === "public" && session.playerIds.length > 0);
  usePhaseAnnouncement(status, mode === "public", intent, signUpsOpen, drawnTeam);

  if (lateJoin) {
    return <SignUpApp initialSnapshot={snapshot} initialSession={initialSession} initialPlayer={initialPlayer} />;
  }
  if (status === "registration") {
    const draw = drawsTeams(snapshot.tournament);
    if (mode === "admin") {
      return draw ? (
        <DrawConsole initialSnapshot={snapshot} initialSession={initialSession} showDemoHint={showDemoHint} />
      ) : (
        <RegistrationConsole initialSnapshot={snapshot} initialSession={initialSession} showDemoHint={showDemoHint} />
      );
    }
    return draw ? (
      <PlayerSignUpApp initialSnapshot={snapshot} initialSession={initialSession} />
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

/**
 * After a random draw: the team this browser's player was drawn into, found
 * by the name it signed up with. Answers "Who are you?" for them, so the
 * scoreboard opens on their team and next match. Never overrides a choice
 * already made ("just watching" included).
 */
function useDrawnTeam(snapshot: TournamentSnapshot, initialPlayer: PlayerChoice, signedUpToDraw: boolean) {
  const player = usePlayer(snapshot.tournament.slug, snapshot.teams, initialPlayer);
  const [signedName] = useSignedName();
  const drawn = snapshot.tournament.status !== "registration" && signedUpToDraw && signedName.trim() !== "";
  const team = drawn
    ? snapshot.teams.find((t) => findSignedUpPlayer(t.members.map((name) => ({ name })), signedName))
    : undefined;
  const member = team ? findSignedUpPlayer(team.members.map((name) => ({ name })), signedName)?.name : undefined;
  const undecided = !player.me && !player.watching;
  const { choose } = player;

  useEffect(() => {
    if (team && member && undecided) choose(team.id, member);
  }, [team, member, undecided, choose]);

  return team && member ? { team, name: member } : null;
}

/** Tells players what just happened when the page changes under them, or when a sign-up link came too late. */
function usePhaseAnnouncement(
  status: TournamentStatus,
  enabled: boolean,
  intent: "view" | "join",
  signUpsOpen: boolean,
  drawn: { team: Team; name: string } | null,
) {
  const toast = useToast();
  const previous = useRef<TournamentStatus | null>(null);
  useEffect(() => {
    const before = previous.current;
    previous.current = status;
    if (!enabled) return;
    if (before === null && intent === "join" && status !== "registration" && !signUpsOpen) {
      toast.show({ message: "Sign-ups have closed. Here's how the tournament is going.", duration: 7000 });
    } else if (before === "registration" && status === "active") {
      const mate = drawn?.team.members.find((m) => m !== drawn.name)?.split(/\s+/)[0];
      toast.show({
        message: drawn
          ? mate
            ? `The teams are drawn: you're with ${mate}, as ${drawn.team.name}. Good luck!`
            : `The teams are drawn: you're playing solo, as ${drawn.team.name}. Good luck!`
          : "The fixtures are out. Good luck!",
        duration: 9000,
      });
    }
    // Only a phase change announces anything; who you were drawn with is read at that moment.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, enabled, intent, signUpsOpen, toast]);
}
