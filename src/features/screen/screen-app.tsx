"use client";

import { AnimatePresence, motion } from "motion/react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useTournament } from "@/client/hooks/use-tournament";
import { useTournamentView, type TournamentView } from "@/client/hooks/use-tournament-view";
import { podium, winnerId, type Match, type TournamentSnapshot } from "@/domain";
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
        "flex h-dvh flex-col overflow-hidden bg-bg px-[3vw] pt-[2.2vh] pb-[2.5vh] text-fg",
        idle && "cursor-none",
      )}
    >
      {view.isFinished ? <FireworksCanvas canvas={fireworks.canvas} className="z-0" /> : null}

      <div className="relative z-10 shrink-0">
        <TopBar view={view} connection={connection} updatedAt={updatedAt} />
      </div>

      <div className="relative z-10 mt-[2.2vh] min-h-0 flex-1">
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
                <div className="mb-[2.2vh] shrink-0">
                  <ChampionBanner view={view} />
                </div>
              ) : null}
              <main className="grid min-h-0 flex-1 grid-cols-12 gap-x-[3vw] overflow-hidden">
                <section className="col-span-6 min-h-0" aria-label="Standings">
                  <p className="kicker mb-2.5">{view.isFinished ? "Final standings" : "Standings"}</p>
                  <Leaderboard view={view} variant="screen" compact={compact} />
                </section>
                <section className="col-span-6 min-h-0" aria-label="Results grid">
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
}: {
  view: TournamentView;
  connection: "live" | "connecting" | "offline";
  updatedAt: number;
}) {
  const now = useNow(10_000);
  return (
    <header className="flex shrink-0 items-end justify-between gap-8">
      <div className="min-w-0">
        <SigniflyBrand variant="screen" className="mb-2" />
        <h1 className="truncate t-h3">{view.tournament.name}</h1>
      </div>
      <div className="flex shrink-0 items-center gap-8 t-large">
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
    <footer className="mt-[2vh] grid shrink-0 grid-cols-12 items-end gap-x-[3vw]">
      <div className="hairline col-span-4 pt-3.5">
        <p className="kicker mb-1.5">{isFinished ? "Final match" : "Latest result"}</p>
        {latest?.result ? (
          <p className="flex items-center gap-3 t-xl">
            <Monogram team={teamsById.get(latest.homeTeamId)!} size="sm" />
            <span className="tabular">
              {latest.result.homeScore}–{latest.result.awayScore}
            </span>
            <Monogram team={teamsById.get(latest.awayTeamId)!} size="sm" />
            <span className="t-regular text-muted">
              {latest.editCount > 0 ? "Edited · " : ""}
              <RelativeTime iso={latest.result.playedAt} />
            </span>
          </p>
        ) : (
          <p className="t-xl text-muted">No results yet</p>
        )}
      </div>
      <div className="hairline col-span-6 pt-3.5">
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
      <div className="col-span-2 flex items-end justify-end gap-3">
        <p className="text-right t-small text-muted">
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
  return (
    <motion.div
      role="status"
      initial={{ y: "110%" }}
      animate={{ y: 0 }}
      exit={{ y: "110%" }}
      transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
      className="fixed inset-x-[3vw] bottom-[3vh] z-20 flex items-center justify-between gap-8 rounded-xs bg-signal-green px-[2.5rem] py-[1.75rem] text-black"
    >
      <div>
        {/* Just "edited" on the TV — who changed it and why lives in the history on phones. */}
        <p className="t-regular opacity-70">{match.editCount > 0 ? "Result edited" : "New result"}</p>
        <p className="t-h3">{winner.name} win</p>
      </div>
      <div className="flex items-center gap-5 t-h3 tabular">
        <Monogram team={home} size="lg" />
        {match.result.homeScore}–{match.result.awayScore}
        <Monogram team={away} size="lg" />
      </div>
    </motion.div>
  );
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
