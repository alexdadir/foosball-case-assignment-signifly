"use client";

import { motion } from "motion/react";
import type { CSSProperties } from "react";
import type { PodiumStep, StandingRow } from "@/domain";
import { cn } from "@/ui/cn";
import { Trophy } from "@/ui/icons";
import { Monogram } from "@/ui/monogram";

/** Seconds after the start when each step begins to rise: bronze, silver, then a pause for gold. */
const RISE_AT = { 3: 0.2, 2: 0.95, 1: 2.0 } as const;
/** From a step starting to rise to its team landing on top. */
const LAND_AFTER = 0.55;
/** When the champions land, for anything that should go off with them (fireworks, confetti, the headline). */
export const CHAMPIONS_LAND_AT = RISE_AT[1] + LAND_AFTER + 0.35;

const HEIGHT = { 1: 1, 2: 0.72, 3: 0.52 } as const;

const STEP_TONE = {
  1: "bg-signal-green text-black",
  2: "bg-white text-black",
  3: "bg-dark-2 text-white shadow-[inset_0_1px_0_var(--color-dark-3)]",
} as const;

type Size = "screen" | "web";

/**
 * The final podium: three steps rising from the floor one by one, bronze and
 * silver first, then a beat, then the champions. Teams level on everything
 * share a step. Step height is set by `--podium-h` on (or above) the podium.
 */
export function Podium({
  steps,
  size,
  delay = 0,
  animate = true,
  highlightTeamId = null,
  onChampionsLand,
  className,
}: {
  steps: PodiumStep[];
  size: Size;
  /** Seconds to wait before the first step rises. */
  delay?: number;
  /** False shows the finished podium at once (reduced motion). */
  animate?: boolean;
  /** The viewer's own team gets a "You" tag. */
  highlightTeamId?: string | null;
  onChampionsLand?: () => void;
  className?: string;
}) {
  const byPlace = new Map(steps.map((s) => [s.place, s]));
  const order = ([2, 1, 3] as const).map((p) => byPlace.get(p)).filter((s): s is PodiumStep => Boolean(s));
  const columns =
    order.length === 3
      ? "grid-cols-[1fr_1.2fr_1fr]"
      : order.length === 2
        ? "grid-cols-[1fr_1.2fr]"
        : "grid-cols-[minmax(0,30rem)] justify-center";

  return (
    <div className={cn("relative", className)}>
      <ol
        className={cn("relative isolate grid items-end", size === "screen" ? "gap-[1.1vw]" : "gap-2 md:gap-3", columns)}
      >
        {order.map((step) => (
          <Column
            key={step.place}
            step={step}
            size={size}
            delay={delay}
            animate={animate}
            highlightTeamId={highlightTeamId}
            onLand={step.place === 1 ? onChampionsLand : undefined}
          />
        ))}
      </ol>
      {/* The floor the steps stand on. */}
      <div aria-hidden="true" className="h-px bg-white/25" />
    </div>
  );
}

function Column({
  step,
  size,
  delay,
  animate,
  highlightTeamId,
  onLand,
}: {
  step: PodiumStep;
  size: Size;
  delay: number;
  animate: boolean;
  highlightTeamId: string | null;
  onLand?: () => void;
}) {
  const { place, rank, rows } = step;
  const gold = place === 1;
  const screen = size === "screen";
  const shared = rows.length > 1;
  const riseAt = delay + RISE_AT[place];
  const monogram = gold ? (screen ? "3xl" : "2xl") : screen ? "2xl" : "xl";
  const tieMonogram = screen ? "xl" : "lg";

  return (
    <li className="relative flex min-w-0 flex-col items-center" aria-label={`${ordinal(rank, shared)}: ${names(rows)}`}>
      {gold ? <Spotlight screen={screen} at={riseAt + LAND_AFTER} animate={animate} /> : null}

      {/* The team, dropping onto its step once the step is up. */}
      <motion.div
        className="relative flex w-full min-w-0 flex-col items-center px-1 text-center"
        // A calm fade-up onto the step: the rising steps carry the drama, the team just arrives.
        initial={animate ? { opacity: 0, y: 18 } : false}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: riseAt + LAND_AFTER, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
        onAnimationComplete={onLand}
      >
        {gold ? (
          <span className={cn("text-signal-green", screen ? "mb-[1.2vh]" : "mb-2")}>
            <Trophy size={screen ? "3.6rem" : "2.75rem"} strokeWidth={1} />
          </span>
        ) : null}
        <div className={cn("flex items-center justify-center", shared ? "-space-x-2" : "")}>
          {rows.map((r) => (
            <Monogram
              key={r.team.id}
              team={r.team}
              size={shared ? tieMonogram : monogram}
              className="shadow-[0_0_0_3px_var(--color-black)]"
            />
          ))}
        </div>
        <p
          className={cn(
            "mt-3 line-clamp-2 w-full break-words",
            gold ? (screen ? "t-h3" : "t-xl md:t-h3") : screen ? "t-xl" : "t-medium md:t-xl",
          )}
        >
          {names(rows)}
        </p>
        <p className={cn("mt-0.5 text-white/60 tabular", screen ? "t-large" : "t-small md:t-regular")}>
          {record(rows[0])}
          {/* Goal difference only where there's room for it on one line. */}
          <span className={screen ? undefined : "max-md:hidden"}> · {goalDifference(rows[0])}</span>
        </p>
        {highlightTeamId && rows.some((r) => r.team.id === highlightTeamId) ? (
          <span className="mt-2 rounded-full bg-white px-2.5 py-0.5 t-small text-black">You</span>
        ) : null}
      </motion.div>

      {/* The step itself, rising out of the floor. */}
      <div
        className={cn("relative w-full overflow-hidden", screen ? "mt-[1.6vh]" : "mt-3")}
        style={{ height: `calc(var(--podium-h) * ${HEIGHT[place]})` }}
      >
        <motion.div
          className={cn("podium-step absolute inset-0 rounded-t-xs", STEP_TONE[place], gold && "podium-step-gold")}
          style={{ "--sheen-delay": `${riseAt + 0.9}s` } as CSSProperties}
          initial={animate ? { y: "101%" } : false}
          animate={{ y: 0 }}
          transition={{
            delay: riseAt,
            type: "spring",
            stiffness: 90,
            damping: 16,
          }}
        >
          <span
            className={cn(
              "flex items-start justify-center leading-none tabular",
              screen
                ? "pt-[1.6vh] text-[4.5rem] tracking-tighter"
                : "pt-3 text-[2.75rem] tracking-tighter md:text-[3.75rem]",
            )}
          >
            {shared ? <span className="opacity-50">=</span> : null}
            {rank}
            <span
              className={cn(
                "ml-0.5 tracking-normal opacity-60",
                screen ? "mt-1 text-[1.4rem]" : "mt-0.5 text-[0.9rem] md:text-[1.1rem]",
              )}
            >
              {suffix(rank)}
            </span>
          </span>
        </motion.div>
      </div>
    </li>
  );
}

/** Slow rays and a green glow behind the champions. */
function Spotlight({ screen, at, animate }: { screen: boolean; at: number; animate: boolean }) {
  return (
    <motion.div
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute left-1/2 -z-10 -translate-x-1/2",
        screen ? "-top-[14vh] size-[min(70vh,44rem)]" : "-top-16 size-[26rem] md:size-[32rem]",
      )}
      initial={animate ? { opacity: 0, scale: 0.6 } : false}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ delay: at, duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
    >
      <div className="podium-rays absolute inset-0" />
      <div className="absolute inset-[18%] rounded-full bg-[radial-gradient(closest-side,rgb(152_254_0/0.28),transparent)]" />
    </motion.div>
  );
}

function names(rows: StandingRow[]) {
  return rows.map((r) => r.team.name).join(" & ");
}

function record(row: StandingRow) {
  return `${row.points} pts · ${row.won}W ${row.lost}L`;
}

function goalDifference(row: StandingRow) {
  return row.goalDifference > 0 ? `+${row.goalDifference}` : `${row.goalDifference}`;
}

function suffix(n: number) {
  return n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
}

export function ordinal(n: number, shared = false) {
  return `${shared ? "=" : ""}${n}${suffix(n)}`;
}
