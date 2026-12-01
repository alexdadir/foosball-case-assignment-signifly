"use client";

import { motion, useInView, useReducedMotion } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { TournamentView } from "@/client/hooks/use-tournament-view";
import { finalHighlights, membersLabel, podium, TEAM_COLORS, type Team } from "@/domain";
import { launchConfetti, type Burst } from "@/ui/confetti";
import { Monogram } from "@/ui/monogram";
import { useIsClient } from "@/ui/use-is-client";
import { ChampionsIllustration } from "./champions-illustration";
import { Podium } from "./podium";

const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

/**
 * The top of a finished tournament's page: who won, the podium, and the
 * numbers worth remembering. The first time this browser sees the result
 * (or when it lands while the page is open), the podium rises and confetti
 * goes off; after that it's shown as it stands, with a button to replay it.
 */
export function FinaleStage({ view, highlightTeamId }: { view: TournamentView; highlightTeamId: string | null }) {
  const steps = podium(view.standings);
  const champions = steps[0]?.rows ?? [];
  const isClient = useIsClient();
  const reduce = useReducedMotion() ?? false;
  const seenKey = `foosball:finale-seen:${view.tournament.slug}:${view.tournament.version}`;
  // Client-only (the podium isn't server-rendered), so reading storage here never mismatches hydration.
  const [run, setRun] = useState(() => (hasSeen(seenKey) ? 0 : 1));
  const confetti = useRef<HTMLCanvasElement>(null);
  const podiumBox = useRef<HTMLDivElement>(null);
  // On a phone the podium starts below the fold: hold the show until it's on screen.
  const inView = useInView(podiumBox, { once: true, amount: 0.5 });
  const stopConfetti = useRef<() => void>(() => {});

  useEffect(() => {
    if (run > 0) markSeen(seenKey);
  }, [run, seenKey]);
  useEffect(() => () => stopConfetti.current(), []);

  if (!view.isFinished || champions.length === 0) return null;
  const [first] = champions;
  const highlights = finalHighlights(view.standings, view.matches);
  const animate = run > 0 && !reduce;

  const celebrate = () => {
    if (!confetti.current || reduce) return;
    stopConfetti.current();
    stopConfetti.current = launchConfetti(confetti.current, choreography(), palette(champions.map((c) => c.team)));
  };

  return (
    <section
      aria-label="Final results"
      className="champion-banner relative overflow-hidden border-y text-white"
      data-theme="dark"
    >
      <div className="container-site grid-site items-end gap-y-10 py-14 md:gap-y-12 md:py-20">
        <div className="col-span-12 lg:col-span-5 lg:row-start-1">
          <p className="kicker mb-4 text-signal-green">
            {champions.length > 1 ? "Co-champions" : "Champions"} · {view.tournament.name}
          </p>
          {/* The name gets the full width; the celebration sits beside the players and record below it. */}
          <h2 className="t-h2 md:t-h1 break-words">{champions.map((c) => c.team.name).join(" & ")}</h2>
          <div className="mt-4 flex items-end justify-between gap-6 md:justify-start md:gap-10">
            <div className="min-w-0 pb-1">
              <p className="t-large text-white/65">{champions.map((c) => membersLabel(c.team)).join(" · ")}</p>
              <p className="mt-1 t-large tabular">
                {plural(first.won, "win")} · {plural(first.lost, "loss", "losses")} · {plural(first.points, "point")}
              </p>
            </div>
            <ChampionsIllustration sizes="(min-width: 48rem) 8.5rem, 6rem" className="h-28 shrink-0 md:h-40" />
          </div>
        </div>

        <div
          ref={podiumBox}
          className="col-span-12 min-h-[19rem] lg:col-span-7 lg:col-start-6 lg:row-span-2 lg:row-start-1 md:min-h-[24rem] flex flex-col justify-end"
        >
          {isClient && (inView || !animate) ? (
            <motion.div
              key={run}
              initial={animate ? { opacity: 0 } : false}
              animate={{ opacity: 1 }}
              transition={{ duration: 0.4, ease: EASE_OUT_EXPO }}
            >
              <Podium
                steps={steps}
                size="web"
                animate={animate}
                highlightTeamId={highlightTeamId}
                onChampionsLand={animate ? celebrate : undefined}
                className="[--podium-h:6.5rem] md:[--podium-h:9.5rem]"
              />
            </motion.div>
          ) : null}
        </div>
        <div className="col-span-12 lg:col-span-5 lg:col-start-1 lg:row-start-2 lg:self-start">
          <dl className="grid grid-cols-3 gap-x-4">
            <Fact label="Goals">
              <span className="tabular">{highlights.goals}</span>
            </Fact>
            {highlights.biggestWin ? (
              <Fact label="Biggest win">
                <span className="flex items-center gap-1.5 whitespace-nowrap tabular">
                  <Monogram team={view.teamsById.get(highlights.biggestWin.match.homeTeamId)!} size="xs" />
                  {highlights.biggestWin.match.result!.homeScore}–{highlights.biggestWin.match.result!.awayScore}
                  <Monogram team={view.teamsById.get(highlights.biggestWin.match.awayTeamId)!} size="xs" />
                </span>
              </Fact>
            ) : null}
            {highlights.bestAttack ? (
              <Fact label="Best attack">
                <span className="flex items-center gap-1.5 tabular">
                  <Monogram team={highlights.bestAttack.team} size="xs" />
                  {highlights.bestAttack.goalsFor}
                </span>
              </Fact>
            ) : null}
          </dl>

          {isClient && !reduce ? (
            <button
              type="button"
              onClick={() => setRun((r) => r + 1)}
              className="hover-line mt-8 t-regular text-white/60 hover:text-white"
            >
              Replay the podium
            </button>
          ) : null}
        </div>
      </div>
      <canvas ref={confetti} aria-hidden="true" className="pointer-events-none fixed inset-0 z-40 size-full" />
    </section>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="hairline min-w-0 pt-3">
      <dt className="kicker mb-1">{label}</dt>
      <dd className="t-large md:t-xl">{children}</dd>
    </div>
  );
}

/** Cannons from both bottom corners as the champions land, then a shower from the top. */
function choreography(): Burst[] {
  const density = Math.min(1, Math.max(0.55, window.innerWidth / 1100));
  const n = (count: number) => Math.round(count * density);
  return [
    { x: -0.02, y: 1.02, angle: -62, spread: 34, count: n(90), power: 4.8 },
    { x: 1.02, y: 1.02, angle: -118, spread: 34, count: n(90), power: 4.8 },
    { x: 0.5, y: -0.06, angle: 90, spread: 150, count: n(150), power: 0.7, delay: 500 },
  ];
}

function palette(teams: Team[]): string[] {
  const root = getComputedStyle(document.documentElement);
  const token = (name: string) => root.getPropertyValue(name).trim();
  const own = teams.map((t) => token(`--color-team-${t.color}`));
  const signal = token("--color-signal-green");
  const others = TEAM_COLORS.filter((c) => !teams.some((t) => t.color === c)).map((c) => token(`--color-team-${c}`));
  return [...own, ...own, ...own, signal, signal, "#ffffff", ...others].filter(Boolean);
}

function hasSeen(key: string) {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(key) === "1";
  } catch {
    return false;
  }
}

function markSeen(key: string) {
  try {
    window.localStorage.setItem(key, "1");
  } catch {
    // Private mode or blocked storage: the podium just plays again next time.
  }
}

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}
