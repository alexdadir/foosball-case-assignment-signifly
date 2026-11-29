"use client";

import { AnimatePresence, motion } from "motion/react";
import { QRCodeSVG } from "qrcode.react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useTournament } from "@/client/hooks/use-tournament";
import { useTournamentView, type TournamentView } from "@/client/hooks/use-tournament-view";
import { winnerId, type Match, type TournamentSnapshot } from "@/domain";
import { cn } from "@/ui/cn";
import { LiveDot } from "@/ui/live-dot";
import { Monogram } from "@/ui/monogram";
import { RelativeTime, useNow } from "@/ui/relative-time";
import { Leaderboard } from "../leaderboard/leaderboard";
import { ResultsMatrix } from "../matrix/results-matrix";
import { ChampionBanner } from "../tournament/champion-banner";
import { useIdleCursor, useWakeLock } from "./screen-hooks";

/**
 * Info-screen mode for the TVs by the table and in the lunch area: dark,
 * scaled for reading at 3–5 m, everything visible without scrolling, and it
 * announces each new result as it lands.
 */
export function ScreenApp({ initialSnapshot }: { initialSnapshot: TournamentSnapshot }) {
  const { snapshot, connection, updatedAt } = useTournament(initialSnapshot.tournament.slug, initialSnapshot);
  const view = useTournamentView(snapshot);
  const announcement = useResultAnnouncement(view);
  useWakeLock();
  const idle = useIdleCursor();

  const compact = view.isFinished && view.teams.length >= 6;

  return (
    <div
      data-screen=""
      data-theme="dark"
      className={cn(
        "flex h-dvh flex-col overflow-hidden bg-bg px-[3vw] pt-[2.2vh] pb-[2.5vh] text-fg",
        idle && "cursor-none",
      )}
    >
      <TopBar view={view} connection={connection} updatedAt={updatedAt} />

      {view.isFinished ? (
        <div className="mt-[2vh] shrink-0">
          <ChampionBanner view={view} size="screen" />
        </div>
      ) : null}

      <main className="mt-[2.2vh] grid min-h-0 flex-1 grid-cols-12 gap-x-[3vw] overflow-hidden">
        <section className="col-span-6 min-h-0" aria-label="Standings">
          <p className="kicker mb-2.5">Standings</p>
          <Leaderboard view={view} variant="screen" compact={compact} />
        </section>
        <section className="col-span-6 min-h-0" aria-label="Results grid">
          <p className="kicker mb-2.5">Results</p>
          <ResultsMatrix view={view} variant="screen" compact={compact} />
        </section>
      </main>

      <BottomBar view={view} />

      <AnimatePresence>
        {announcement ? <Announcement key={announcement.id + announcement.version} match={announcement} view={view} /> : null}
      </AnimatePresence>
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
        <p className="kicker mb-1">Signifly Foosball</p>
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

function BottomBar({ view }: { view: TournamentView }) {
  const { latest, next, teamsById, isFinished, clinched, standings } = view;
  const url = usePublicUrl(view.tournament.slug, !isFinished);

  return (
    <footer className="mt-[2vh] grid shrink-0 grid-cols-12 items-end gap-x-[3vw]">
      <div className="hairline col-span-4 pt-3.5">
        <p className="kicker mb-1.5">Latest result</p>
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
          <p className="t-xl">Final standings · results locked</p>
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
  const home = view.teamsById.get(match.homeTeamId)!;
  const away = view.teamsById.get(match.awayTeamId)!;
  const winner = view.teamsById.get(winnerId(match)!)!;
  if (!match.result) return null;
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
  if (anyChange) {
    // Adjusting state during render on purpose (React's "storing info from previous renders" pattern).
    setSeen(new Map(view.matches.map((m) => [m.id, scoreKey(m)])));
    if (changed) setCurrent(changed);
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
