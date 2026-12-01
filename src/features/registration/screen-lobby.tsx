"use client";

import { AnimatePresence, motion } from "motion/react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState } from "react";
import { useTournament } from "@/client/hooks/use-tournament";
import {
  DEFAULT_REGISTRATION,
  drawnTeamCount,
  drawsTeams,
  entrantCount,
  signUpCapacity,
  signUpState,
  type Player,
  type Team,
  type TournamentSnapshot,
} from "@/domain";
import { cn } from "@/ui/cn";
import { LiveDot } from "@/ui/live-dot";
import { Monogram } from "@/ui/monogram";
import { NumberRoll } from "@/ui/number-roll";
import { useNow } from "@/ui/relative-time";
import { SigniflyBrand } from "../chrome/signifly-logo";
import { ScreenBackLink } from "../screen/screen-back-link";
import { useIdleCursor, useWakeLock } from "../screen/screen-hooks";
import { Initials } from "../draw/draw-board";
import { PlayerMeter, PlayerRoster } from "../draw/player-roster";
import { TournamentDeletedView } from "../tournament/tournament-deleted-view";
import { Roster } from "./roster";
import { useJoinUrl } from "./share";
import { CapacityMeter, DeadlineText, SignUpBadge } from "./sign-up-status";

/**
 * Screen mode while sign-ups are open: the TV in the lunch area becomes the
 * poster. A big QR code, the spots left, who's in, and a banner each time a
 * team (or, for random teams, a player) signs up. When the fixtures are
 * drawn it turns into the scoreboard.
 */
export function ScreenLobby({ initialSnapshot }: { initialSnapshot: TournamentSnapshot }) {
  const slug = initialSnapshot.tournament.slug;
  const { snapshot, connection, isDeleted } = useTournament(slug, initialSnapshot);
  const now = useNow(10_000, snapshot.tournament.registration?.closesAt);
  const url = useJoinUrl(slug);
  const draw = drawsTeams(snapshot.tournament);
  const arrival = useArrival<Team | Player>(draw ? snapshot.players : snapshot.teams);
  useWakeLock();
  const idle = useIdleCursor();

  if (isDeleted) return <TournamentDeletedView variant="screen" />;

  const { tournament, teams, players } = snapshot;
  const registration = tournament.registration ?? DEFAULT_REGISTRATION;
  const capacity = signUpCapacity(registration);
  const entrants = entrantCount(snapshot);
  const state = signUpState(tournament, entrants, new Date(now));
  const spotsLeft = Math.max(0, capacity - entrants);
  const ordered = [...teams].sort((a, b) => a.seed - b.seed);

  return (
    <div
      data-screen=""
      data-theme="dark"
      className={cn(
        "flex h-dvh flex-col overflow-hidden bg-bg px-[3vw] pt-[2.2vh] pb-[3vh] text-fg",
        idle && "cursor-none",
      )}
    >
      <header className="flex shrink-0 items-end justify-between gap-8">
        <div className="min-w-0">
          <SigniflyBrand variant="screen" className="mb-2" />
          <h1 className="truncate t-h3">{tournament.name}</h1>
        </div>
        <div className="flex shrink-0 items-center gap-8 t-large">
          <ScreenBackLink slug={slug} idle={idle} />
          <SignUpBadge state={state} />
          <LiveDot status={connection} showLabel={connection !== "live"} />
          <time className="tabular" suppressHydrationWarning>
            {new Date(now).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
          </time>
        </div>
      </header>

      <main className="mt-[4vh] grid min-h-0 flex-1 grid-cols-12 gap-x-[4vw]">
        <section className="col-span-5 flex min-h-0 flex-col justify-between" aria-label="Sign up">
          <div>
            <p className="kicker mb-3">
              {state.open ? "Sign-ups are open" : state.reason === "full" ? "Full house" : "Sign-ups closed"}
            </p>
            {state.open ? (
              <>
                <p className="t-display tabular">
                  <NumberRoll value={spotsLeft} />
                </p>
                <p className="mt-2 t-h3">{spotsLeft === 1 ? "spot left" : "spots left"}</p>
              </>
            ) : (
              <p className="t-h2">
                {state.reason === "full"
                  ? "Every spot is taken."
                  : draw
                    ? "The teams get drawn soon."
                    : "The fixtures get drawn soon."}
              </p>
            )}
            {draw ? (
              <PlayerMeter count={players.length} capacity={capacity} className="mt-[3vh] max-w-[28rem]" />
            ) : (
              <CapacityMeter teams={ordered} maxTeams={registration.maxTeams} className="mt-[3vh] max-w-[28rem]" />
            )}
            {draw ? (
              <p className="mt-[3vh] t-xl">
                Random teams of two
                <span className="text-muted">
                  {players.length >= 3 ? ` · ${drawnTeamCount(players.length)} teams so far` : " · drawn live"}
                </span>
              </p>
            ) : null}
            {registration.closesAt && state.open ? (
              <p className="mt-[3vh] t-xl text-muted">
                Closes <DeadlineText iso={registration.closesAt} className="text-fg" /> ·{" "}
                <DeadlineText iso={registration.closesAt} show="countdown" />
              </p>
            ) : null}
          </div>

          {state.open ? (
            <div className="flex items-end gap-6">
              <div className="rounded-xs bg-white p-3">
                {url.startsWith("http") ? (
                  <QRCodeSVG value={url} size={240} className="size-[min(26vh,15rem)]" />
                ) : (
                  <div className="size-[min(26vh,15rem)]" />
                )}
              </div>
              <p className="pb-1 t-xl">
                Scan to sign up
                <br />
                <span className="text-muted">{draw ? "just your name" : "takes a minute"}</span>
              </p>
            </div>
          ) : null}
        </section>

        <section className="col-span-7 min-h-0" aria-label="Who's in">
          <p className="kicker mb-3">
            Who&apos;s in · {entrants} of {capacity}
          </p>
          {draw ? (
            <PlayerRoster players={players} capacity={capacity} variant="screen" />
          ) : (
            <Roster teams={teams} maxTeams={registration.maxTeams} variant="screen" />
          )}
        </section>
      </main>

      <AnimatePresence>
        {arrival ? (
          <motion.div
            key={arrival.id}
            role="status"
            initial={{ y: "120%" }}
            animate={{ y: 0 }}
            exit={{ y: "120%" }}
            transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-x-[3vw] bottom-[3vh] z-20 flex items-center justify-between gap-8 rounded-xs bg-signal-green px-[2.5rem] py-[1.75rem] text-black"
          >
            <div>
              <p className="t-regular opacity-70">{"members" in arrival ? "Just signed up" : "Just joined the draw"}</p>
              <p className="t-h3">{arrival.name}</p>
            </div>
            {"members" in arrival ? (
              <div className="flex items-center gap-5">
                <span className="t-large opacity-70">{arrival.members.join(" & ")}</span>
                <Monogram team={arrival} size="lg" />
              </div>
            ) : (
              <div className="flex items-center gap-5">
                <span className="t-large opacity-70">Teammate: drawn at random</span>
                <Initials name={arrival.name} size="lg" className="border-black/30" />
              </div>
            )}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

/** The team (or draw player) that just signed up while the screen was watching, shown for a few seconds. */
function useArrival<T extends { id: string }>(teams: T[]) {
  const [known, setKnown] = useState(() => new Set(teams.map((t) => t.id)));
  const [arrival, setArrival] = useState<T | null>(null);

  const fresh = teams.filter((t) => !known.has(t.id));
  const gone = [...known].some((id) => !teams.some((t) => t.id === id));
  if (fresh.length || gone) {
    // Adjusting state during render (React's "storing info from previous renders" pattern).
    setKnown(new Set(teams.map((t) => t.id)));
    if (fresh.length) setArrival(fresh[fresh.length - 1]);
  }

  useEffect(() => {
    if (!arrival) return;
    const id = setTimeout(() => setArrival(null), 7000);
    return () => clearTimeout(id);
  }, [arrival]);

  return arrival;
}
