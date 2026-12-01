"use client";

import { motion, useReducedMotion } from "motion/react";
import { Fragment, useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import type { TournamentView } from "@/client/hooks/use-tournament-view";
import { finalHighlights, membersLabel, podium, TEAM_COLORS, type PodiumStep, type Team } from "@/domain";
import { cn } from "@/ui/cn";
import { launchFireworks, type Fireworks } from "@/ui/fireworks";
import { Monogram } from "@/ui/monogram";
import { ChampionsIllustration } from "../finale/champions-illustration";
import { CHAMPIONS_LAND_AT, ordinal, Podium } from "../finale/podium";

const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;

/**
 * What a finished tournament's TV shows, in turn: the podium (with
 * fireworks), then the full final table, then the podium again. When the
 * screen sees the last score land, a "Full time" card plays first.
 */
export type FinaleScene = "intro" | "podium" | "table";

const SCENE_MS: Record<FinaleScene, number> = {
  intro: 3800,
  podium: 45_000,
  table: 25_000,
};

export function useFinaleScene(isFinished: boolean) {
  const [scene, setScene] = useState<FinaleScene | null>(isFinished ? "podium" : null);
  const [wasFinished, setWasFinished] = useState(isFinished);
  const [key, setKey] = useState(0);

  if (isFinished !== wasFinished) {
    // Adjusting state during render on purpose (React's "storing info from previous renders" pattern).
    setWasFinished(isFinished);
    setScene(isFinished ? "intro" : null);
    setKey((k) => k + 1);
  }

  useEffect(() => {
    if (!scene) return;
    const id = setTimeout(() => {
      setScene(scene === "podium" ? "table" : "podium");
      setKey((k) => k + 1);
    }, SCENE_MS[scene]);
    return () => clearTimeout(id);
  }, [scene, key]);

  return { scene, key, durationMs: scene ? SCENE_MS[scene] : 0 };
}

/** The full-screen "Full time" card, shown once when the last score comes in. */
export function FinaleIntro({ view }: { view: TournamentView }) {
  const { goals } = finalHighlights(view.standings, view.matches);
  return (
    <motion.div
      className="fixed inset-0 z-30 flex flex-col items-center justify-center bg-black px-[6vw] text-center text-white"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.6 } }}
      transition={{ duration: 0.4 }}
    >
      <motion.p
        className="kicker t-large"
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.25, duration: 0.6, ease: EASE_OUT_EXPO }}
      >
        {view.tournament.name}
      </motion.p>
      <motion.h2
        className="mt-[2vh] text-[4.5rem] leading-[0.9] tracking-tighter sm:text-[6.5rem] xl:text-[8.5rem]"
        initial={{ opacity: 0, scale: 0.86, filter: "blur(12px)" }}
        animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }}
        transition={{ delay: 0.45, duration: 1.1, ease: EASE_OUT_EXPO }}
      >
        Full time.
      </motion.h2>
      <motion.p
        className="mt-[3vh] t-xl text-white/60 tabular"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.3, duration: 0.6 }}
      >
        All {view.progress.total} matches played · {goals} goals · and the champions are…
      </motion.p>
      <motion.div
        aria-hidden="true"
        className="mt-[5vh] h-px w-[22vw] origin-left bg-signal-green"
        initial={{ scaleX: 0 }}
        animate={{ scaleX: 1 }}
        transition={{
          delay: 1.2,
          duration: (SCENE_MS.intro - 1400) / 1000,
          ease: "linear",
        }}
      />
    </motion.div>
  );
}

/**
 * The podium scene: the champions' statement on the left, the podium on the
 * right, the highlights and the rest of the field below. Fireworks go off
 * when the champions land.
 */
export function PodiumScene({ view, fireworks }: { view: TournamentView; fireworks: RefObject<Fireworks | null> }) {
  const reduce = useReducedMotion() ?? false;
  const steps = podium(view.standings);
  const champions = steps[0]?.rows ?? [];
  const highlights = finalHighlights(view.standings, view.matches);
  const rest = view.standings.filter((r) => r.rank > (steps.at(-1)?.rank ?? 0));
  const shownRest = rest.slice(0, 5);
  const headlineAt = reduce ? 0 : CHAMPIONS_LAND_AT;

  // No fireworks with reduced motion (the engine never starts), so there's nothing to fire then.
  const celebrate = () => fireworks.current?.salvo(7, 1800);

  if (champions.length === 0) return null;
  const [first] = champions;

  return (
    <div className="flex flex-col gap-y-10 xl:grid xl:h-full xl:min-h-0 xl:grid-cols-12 xl:gap-x-[3vw]">
      <section aria-label="Champions" className="flex min-h-0 flex-col justify-between py-[1vh] xl:col-span-5">
        <div>
          <Reveal at={headlineAt - 0.4} reduce={reduce}>
            <p className="kicker t-large text-signal-green">
              {champions.length > 1 ? "Co-champions" : "Champions"} · {view.tournament.name}
            </p>
          </Reveal>
          <h2 className="mt-[1.5vh] text-[3.25rem] leading-[0.95] tracking-tighter sm:text-[4.25rem] xl:text-[5.25rem]">
            {champions
              .map((c) => c.team.name)
              .join(" & ")
              .split(" ")
              .map((word, i) => (
                <Fragment key={`${word}-${i}`}>
                  {i > 0 ? " " : null}
                  <motion.span
                    className="inline-block"
                    initial={reduce ? false : { opacity: 0, y: "0.4em", filter: "blur(10px)" }}
                    animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
                    transition={{
                      delay: headlineAt + i * 0.09,
                      duration: 0.8,
                      ease: EASE_OUT_EXPO,
                    }}
                  >
                    {word}
                  </motion.span>
                </Fragment>
              ))}
          </h2>
          <Reveal at={headlineAt + 0.5} reduce={reduce}>
            <p className="mt-[1.5vh] t-xl text-white/65">{champions.map((c) => membersLabel(c.team)).join(" · ")}</p>
            <p className="mt-1 t-xl tabular">
              {first.won} {first.won === 1 ? "win" : "wins"} · {first.lost} {first.lost === 1 ? "loss" : "losses"} ·{" "}
              {first.points} points · {first.goalDifference > 0 ? "+" : ""}
              {first.goalDifference} goal difference
            </p>
          </Reveal>
        </div>

        {/* The celebration fills the room between the name and the numbers; it fades in, no bounce. */}
        <motion.div
          className="flex h-[28vh] min-h-0 items-center py-[2vh] xl:h-auto xl:flex-1"
          initial={reduce ? false : { opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: headlineAt + 0.8, duration: 0.9, ease: EASE_OUT_EXPO }}
        >
          <ChampionsIllustration sizes="32vh" className="h-full max-h-[32vh]" />
        </motion.div>

        <dl className="grid grid-cols-1 gap-x-[1.5vw] gap-y-5 sm:grid-cols-3">
          <Fact at={headlineAt + 1} reduce={reduce} label="Goals scored">
            <span className="tabular">{highlights.goals}</span>
            <span className="t-large whitespace-nowrap text-white/55">in {highlights.played}</span>
          </Fact>
          {highlights.biggestWin ? (
            <Fact at={headlineAt + 1.15} reduce={reduce} label="Biggest win">
              <BiggestWin view={view} win={highlights.biggestWin} />
            </Fact>
          ) : null}
          {highlights.bestAttack ? (
            <Fact at={headlineAt + 1.3} reduce={reduce} label="Best attack">
              <span className="flex min-w-0 items-center gap-2.5">
                <Monogram team={highlights.bestAttack.team} size="md" />
                <span className="tabular">{highlights.bestAttack.goalsFor}</span>
                <span className="t-large text-white/55">goals</span>
              </span>
            </Fact>
          ) : highlights.unbeaten.length > 0 ? (
            <Fact at={headlineAt + 1.3} reduce={reduce} label="Unbeaten">
              <span className="flex items-center gap-1.5">
                {highlights.unbeaten.map((r) => (
                  <Monogram key={r.team.id} team={r.team} size="md" />
                ))}
              </span>
            </Fact>
          ) : null}
        </dl>
      </section>

      <section aria-label="Podium" className="flex min-h-0 flex-col justify-end xl:col-span-7">
        <Podium
          steps={steps}
          size="screen"
          animate={!reduce}
          onChampionsLand={celebrate}
          className="[--podium-h:min(27vh,15rem)]"
        />
        {shownRest.length > 0 ? (
          <Reveal at={reduce ? 0 : CHAMPIONS_LAND_AT + 1.6} reduce={reduce}>
            <ol
              className="mt-[2.2vh] flex flex-wrap items-center gap-x-[2vw] gap-y-2 overflow-hidden xl:flex-nowrap"
              aria-label="Rest of the field"
            >
              {shownRest.map((r) => (
                <li key={r.team.id} className="flex min-w-0 items-center gap-2.5">
                  <span className="t-large text-white/50 tabular">{ordinal(r.rank, r.sharedRank)}</span>
                  <Monogram team={r.team} size="sm" />
                  <span className="truncate t-large">{r.team.name}</span>
                  <span className="t-large text-white/50 tabular">{r.points}</span>
                </li>
              ))}
              {rest.length > shownRest.length ? (
                <li className="shrink-0 t-large text-white/50">+{rest.length - shownRest.length} more</li>
              ) : null}
            </ol>
          </Reveal>
        ) : null}
      </section>
    </div>
  );
}

function BiggestWin({ view, win }: { view: TournamentView; win: { match: TournamentView["matches"][number] } }) {
  const { match } = win;
  const home = view.teamsById.get(match.homeTeamId)!;
  const away = view.teamsById.get(match.awayTeamId)!;
  return (
    <span className="flex items-center gap-2.5 tabular">
      <Monogram team={home} size="md" />
      {match.result!.homeScore}–{match.result!.awayScore}
      <Monogram team={away} size="md" />
    </span>
  );
}

function Fact({ label, at, reduce, children }: { label: string; at: number; reduce: boolean; children: ReactNode }) {
  return (
    <motion.div
      className="hairline min-w-0 pt-[1.4vh]"
      initial={reduce ? false : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay: at, duration: 0.7, ease: EASE_OUT_EXPO }}
    >
      <dt className="kicker mb-1.5">{label}</dt>
      <dd className="flex flex-wrap items-baseline gap-x-2 t-h3">{children}</dd>
    </motion.div>
  );
}

function Reveal({ at, reduce, children }: { at: number; reduce: boolean; children: ReactNode }) {
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        delay: Math.max(0, at),
        duration: 0.7,
        ease: EASE_OUT_EXPO,
      }}
    >
      {children}
    </motion.div>
  );
}

/**
 * Runs the fireworks on a full-screen canvas while `active`, in the podium
 * teams' colours. Returns the canvas ref and a handle to fire salvos.
 */
export function useFireworks(active: boolean, steps: PodiumStep[]) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const handle = useRef<Fireworks | null>(null);
  const reduce = useReducedMotion() ?? false;
  const teams = steps.flatMap((s) => s.rows.map((r) => r.team));
  const colorKey = teams.map((t) => t.color).join(",");

  useEffect(() => {
    if (!active || reduce || !canvas.current) return;
    const fireworks = launchFireworks(canvas.current, {
      colors: palette(colorKey.split(",") as Team["color"][]),
    });
    handle.current = fireworks;
    return () => {
      fireworks.stop();
      handle.current = null;
    };
  }, [active, reduce, colorKey]);

  return { canvas, handle };
}

export function FireworksCanvas({
  canvas,
  className,
}: {
  canvas: RefObject<HTMLCanvasElement | null>;
  className?: string;
}) {
  return (
    <canvas ref={canvas} aria-hidden="true" className={cn("pointer-events-none fixed inset-0 size-full", className)} />
  );
}

/** Heavy on the podium teams' colours and Signifly green, with white and a few other team tones. */
function palette(colors: Team["color"][]): string[] {
  const root = getComputedStyle(document.documentElement);
  const token = (name: string) => root.getPropertyValue(name).trim();
  const own = colors.filter(Boolean).map((c) => token(`--color-team-${c}`));
  const signal = token("--color-signal-green");
  const others = TEAM_COLORS.filter((c) => !colors.includes(c)).map((c) => token(`--color-team-${c}`));
  return [...own, ...own, signal, signal, "#ffffff", ...others].filter(Boolean);
}
