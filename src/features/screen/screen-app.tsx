"use client";

import { AnimatePresence, motion } from "motion/react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useTournament } from "@/client/hooks/use-tournament";
import { useTournamentView, type TournamentView } from "@/client/hooks/use-tournament-view";
import { podium, winnerId, type Match, type Team, type TournamentSnapshot } from "@/domain";
import { cn } from "@/ui/cn";
import { LiveDot } from "@/ui/live-dot";
import { Monogram } from "@/ui/monogram";
import { RelativeTime, useNow } from "@/ui/relative-time";
import { SigniflyBrand } from "../chrome/signifly-logo";
import { Leaderboard } from "../leaderboard/leaderboard";
import { ResultsMatrix } from "../matrix/results-matrix";
import { ChampionBanner } from "../tournament/champion-banner";
import { TournamentDeletedView } from "../tournament/tournament-deleted-view";
import { FinaleIntro, FireworksCanvas, PodiumScene, useFinaleScene, useFireworks, type FinaleScene } from "./finale";
import { ScreenBackLink } from "./screen-back-link";
import { useIdleCursor, useWakeLock } from "./screen-hooks";

/**
 * Info-screen mode for the TVs by the table and in the lunch area: dark,
 * scaled for reading at 3–5 m, everything visible without scrolling, and it
 * announces each new result as it lands. Once the last score is in, it
 * plays "Full time", raises the podium under fireworks, and from then on
 * alternates between the podium and the full final table.
 */
export function ScreenApp({ initialSnapshot }: { initialSnapshot: TournamentSnapshot }) {
  const { snapshot, connection, updatedAt, isDeleted } = useTournament(
    initialSnapshot.tournament.slug,
    initialSnapshot,
  );
  const view = useTournamentView(snapshot);
  const announcement = useResultAnnouncement(view);
  useWakeLock();
  const idle = useIdleCursor();

  const finale = useFinaleScene(view.isFinished);
  const fireworks = useFireworks(finale.scene === "podium", podium(view.standings));

  if (isDeleted) return <TournamentDeletedView variant="screen" />;
  const compact = view.isFinished && view.teams.length >= 6;
  // Scenes cross-fade when they change, but whatever is up when the page loads shows at once (and in the
  // server HTML). Only this wrapper skips its fade: the podium inside still plays its reveal.
  const sceneFade = finale.key === 0 ? false : { opacity: 0 };

  return (
    <div
      data-screen=""
      data-theme="dark"
      className={cn(
        // A TV fits everything on one screen; a narrower window stacks the sections and scrolls.
        "flex min-h-dvh flex-col bg-bg px-4 pt-4 pb-5 text-fg sm:px-6 xl:h-dvh xl:overflow-hidden xl:px-[3vw] xl:pt-[2.2vh] xl:pb-[2.5vh]",
        idle && "cursor-none",
      )}
    >
      {view.isFinished ? <FireworksCanvas canvas={fireworks.canvas} className="z-0" /> : null}

      <div className="relative z-10 shrink-0">
        <TopBar view={view} connection={connection} updatedAt={updatedAt} idle={idle} />
      </div>

      <div className="relative z-10 mt-6 min-h-0 flex-1 xl:mt-[2.2vh]">
        <AnimatePresence mode="wait">
          {finale.scene === "podium" ? (
            <motion.div
              key={`podium-${finale.key}`}
              className="h-full"
              initial={sceneFade}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.6 } }}
            >
              <PodiumScene view={view} fireworks={fireworks.handle} />
            </motion.div>
          ) : finale.scene !== "intro" ? (
            <motion.div
              key={`table-${finale.key}`}
              className="flex h-full flex-col"
              initial={sceneFade}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, transition: { duration: 0.6 } }}
            >
              {view.isFinished ? (
                <div className="mb-6 shrink-0 xl:mb-[2.2vh]">
                  <ChampionBanner view={view} />
                </div>
              ) : null}
              <main className="flex flex-col gap-y-10 xl:grid xl:min-h-0 xl:flex-1 xl:grid-cols-12 xl:gap-x-[3vw] xl:overflow-hidden">
                <section className="min-h-0 xl:col-span-6" aria-label="Standings">
                  <p className="kicker mb-2.5">{view.isFinished ? "Final standings" : "Standings"}</p>
                  <Leaderboard view={view} variant="screen" compact={compact} />
                </section>
                <section className="min-h-0 xl:col-span-6" aria-label="Results grid">
                  <p className="kicker mb-2.5">Results</p>
                  <ResultsMatrix view={view} variant="screen" compact={compact} />
                </section>
              </main>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>

      <div className="relative z-10 shrink-0">
        <BottomBar view={view} scene={finale.scene} sceneKey={finale.key} sceneMs={finale.durationMs} />
      </div>

      <AnimatePresence>
        {/* Once it's over, the finale tells the story; the last result is in the footer. */}
        {announcement && !view.isFinished ? (
          <Announcement key={announcement.id + announcement.version} match={announcement} view={view} />
        ) : null}
      </AnimatePresence>
      <AnimatePresence>{finale.scene === "intro" ? <FinaleIntro view={view} /> : null}</AnimatePresence>
    </div>
  );
}

function TopBar({
  view,
  connection,
  updatedAt,
  idle,
}: {
  view: TournamentView;
  connection: "live" | "connecting" | "offline";
  updatedAt: number;
  idle: boolean;
}) {
  const now = useNow(10_000);
  return (
    <header className="flex shrink-0 flex-wrap items-end justify-between gap-x-8 gap-y-3">
      <div className="min-w-0 max-sm:w-full">
        <SigniflyBrand variant="screen" className="mb-2" />
        <h1 className="truncate t-h3">{view.tournament.name}</h1>
      </div>
      <div className="flex shrink-0 items-center gap-5 t-medium sm:gap-8 sm:t-large">
        <ScreenBackLink slug={view.tournament.slug} idle={idle} />
        <span className="text-muted tabular">
          {view.progress.played}/{view.progress.total} played
        </span>
        {view.isFinished ? (
          <span className="text-muted">Final standings</span>
        ) : (
          <span className="flex items-center gap-3">
            <LiveDot status={connection} />
            {connection === "offline" ? (
              <span className="t-small text-muted">
                updated <RelativeTime iso={new Date(updatedAt).toISOString()} />
              </span>
            ) : null}
          </span>
        )}
        <time className="tabular" suppressHydrationWarning>
          {new Date(now).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" })}
        </time>
      </div>
    </header>
  );
}

function BottomBar({
  view,
  scene,
  sceneKey,
  sceneMs,
}: {
  view: TournamentView;
  scene: FinaleScene | null;
  sceneKey: number;
  sceneMs: number;
}) {
  const { latest, next, teamsById, isFinished, clinched, standings } = view;
  const url = usePublicUrl(view.tournament.slug, !isFinished);

  return (
    <footer className="mt-10 grid shrink-0 grid-cols-1 items-end gap-x-[3vw] gap-y-6 sm:grid-cols-2 xl:mt-[2vh] xl:grid-cols-12">
      <div className="hairline min-w-0 pt-3.5 xl:col-span-4">
        <p className="kicker mb-1.5">{isFinished ? "Final match" : "Latest result"}</p>
        {latest?.result ? (
          <p className="flex flex-wrap items-center gap-x-3 gap-y-1 t-xl">
            <Monogram team={teamsById.get(latest.homeTeamId)!} size="sm" />
            <span className="tabular">
              {latest.result.homeScore}–{latest.result.awayScore}
            </span>
            <Monogram team={teamsById.get(latest.awayTeamId)!} size="sm" />
            <span className="t-regular whitespace-nowrap text-muted">
              {latest.editCount > 0 ? "Edited · " : ""}
              <RelativeTime iso={latest.result.playedAt} />
            </span>
          </p>
        ) : (
          <p className="t-xl text-muted">No results yet</p>
        )}
      </div>
      <div className="hairline min-w-0 pt-3.5 xl:col-span-6">
        <p className="kicker mb-1.5">
          {isFinished ? "Status" : next ? "Next up" : clinched ? "Title clinched" : "Status"}
        </p>
        {isFinished ? (
          <>
            <p className="t-xl">
              Results locked{" "}
              <span className="text-muted">· {scene === "table" ? "podium next" : "full table next"}</span>
            </p>
            {/* Fills over the current scene, so nobody is surprised when the view changes. */}
            <div className="mt-2.5 h-0.5 w-full overflow-hidden bg-white/10" aria-hidden="true">
              <div
                key={sceneKey}
                className="h-full origin-left bg-white/45"
                style={{ animation: `scene-progress ${sceneMs}ms linear both` }}
              />
            </div>
          </>
        ) : next ? (
          <p className="flex min-w-0 items-center gap-3 t-xl">
            <Monogram team={teamsById.get(next.homeTeamId)!} size="sm" />
            <span className="truncate">
              {teamsById.get(next.homeTeamId)!.name} <span className="text-muted">vs</span>{" "}
              {teamsById.get(next.awayTeamId)!.name}
            </span>
            <Monogram team={teamsById.get(next.awayTeamId)!} size="sm" />
          </p>
        ) : clinched && standings[0] ? (
          <p className="flex items-center gap-3 t-xl">
            <Monogram team={standings[0].team} size="sm" /> {standings[0].team.name} can&apos;t be caught
          </p>
        ) : (
          <p className="t-xl">All matches played</p>
        )}
      </div>
      <div className="flex items-end justify-end gap-3 sm:col-span-2 xl:col-span-2">
        <p className="text-right t-small whitespace-nowrap text-muted">
          {isFinished ? (
            <>
              Scan to view
              <br />
              final results
            </>
          ) : (
            <>
              Played? Scan to
              <br />
              report your score
            </>
          )}
        </p>
        <div className="rounded-xs bg-white p-1.5">
          {url ? <QRCodeSVG value={url} size={96} className="size-[4.25rem]" /> : <div className="size-[4.25rem]" />}
        </div>
      </div>
    </footer>
  );
}

/** Full-width banner when a result lands, so nobody at the table misses it. */
function Announcement({ match, view }: { match: Match; view: TournamentView }) {
  const home = view.teamsById.get(match.homeTeamId);
  const away = view.teamsById.get(match.awayTeamId);
  const winId = winnerId(match);
  const winner = winId ? view.teamsById.get(winId) : undefined;
  if (!match.result || !home || !away || !winner) return null;
  const loser = winner.id === home.id ? away : home;
  return (
    <motion.div
      role="status"
      initial={{ y: "110%" }}
      animate={{ y: 0 }}
      exit={{ y: "110%" }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-x-4 bottom-4 z-20 flex flex-col items-start gap-3 rounded-xs bg-signal-green px-5 py-4 text-black sm:inset-x-6 sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:px-8 sm:py-6 xl:inset-x-[3vw] xl:bottom-[3vh] xl:px-[2.5rem] xl:py-[1.75rem]"
    >
      <div className="min-w-0">
        {/* Just "edited" on the TV — who changed it and why lives in the history on phones. */}
        <p className="t-regular opacity-70">{match.editCount > 0 ? "Result edited" : "New result"}</p>
        <p className="t-xl sm:t-h3">
          {winner.name} win against {loser.name}
        </p>
      </div>
      <div className="flex shrink-0 items-center gap-4 t-xl tabular sm:gap-5 sm:t-h3">
        <Monogram team={home} size="lg" className={onGreen(home)} />
        {match.result.homeScore}–{match.result.awayScore}
        <Monogram team={away} size="lg" className={onGreen(away)} />
      </div>
    </motion.div>
  );
}

/** A green team's tile would vanish on the green banner, so it gets a border. */
function onGreen(team: Team) {
  return team.color === "green" ? "border-2 border-black" : undefined;
}

/** Watches for scores that change while the screen is open (keyed on the score itself). */
function useResultAnnouncement(view: TournamentView) {
  const scoreKey = (m: Match) => (m.result ? `${m.result.homeScore}-${m.result.awayScore}` : "");
  const [seen, setSeen] = useState(() => new Map(view.matches.map((m) => [m.id, scoreKey(m)])));
  const [current, setCurrent] = useState<Match | null>(null);

  const changed = view.matches.find((m) => m.result && scoreKey(m) !== (seen.get(m.id) ?? ""));
  const anyChange = view.matches.some((m) => scoreKey(m) !== (seen.get(m.id) ?? ""));
  const currentRemoved = current !== null && !view.matches.some((m) => m.id === current.id);
  if (anyChange || currentRemoved) {
    // Adjusting state during render on purpose (React's "storing info from previous renders" pattern).
    setSeen(new Map(view.matches.map((m) => [m.id, scoreKey(m)])));
    if (changed) setCurrent(changed);
    else if (currentRemoved) setCurrent(null);
  }

  useEffect(() => {
    if (!current) return;
    const id = setTimeout(() => setCurrent(null), 8000);
    return () => clearTimeout(id);
  }, [current]);

  return current;
}

function usePublicUrl(slug: string, directReport: boolean) {
  return useSyncExternalStore(
    () => () => {},
    () => `${window.location.origin}/t/${slug}${directReport ? "?report=1" : ""}`,
    () => null,
  );
}
