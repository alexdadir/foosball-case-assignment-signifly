"use client";

import {
  animate,
  AnimatePresence,
  motion,
  useMotionValue,
  useReducedMotion,
  useTransform,
  type Transition,
} from "motion/react";
import { useEffect, useEffectEvent, useId, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { TEAM_COLORS, type Outcome, type ResultInsight, type Team } from "@/domain";
import { cn } from "@/ui/cn";
import { launchConfetti, type Burst } from "@/ui/confetti";
import { Close } from "@/ui/icons";
import { Monogram } from "@/ui/monogram";
import { useIsClient } from "@/ui/use-is-client";
import type { Celebration } from "./celebration";

const EASE_OUT_EXPO = [0.22, 1, 0.36, 1] as const;
/** Lets the score sheet slide away before the moment lands. */
const ENTER_DELAY = 0.18;
/** How long the moment stays up, unless the pointer or focus is on it. */
const DURATION_MS = { win: 7000, loss: 6000 } as const;

/**
 * The moment after you report your own match. A win gets the black stage,
 * confetti in your team's colour and a word that fits ("On a streak.");
 * a loss gets a calm pink card and the next chance to bounce back.
 *
 * Non-modal on purpose: the "Saved · Undo" toast stays on top and usable,
 * Escape / a tap outside / Continue close it, and it closes on its own.
 */
export function CelebrationOverlay({
  celebration,
  onDismiss,
}: {
  celebration: Celebration | null;
  onDismiss: () => void;
}) {
  const isClient = useIsClient();
  if (!isClient) return null;
  return createPortal(
    <AnimatePresence>
      {celebration ? <Moment key={celebration.id} celebration={celebration} onDismiss={onDismiss} /> : null}
    </AnimatePresence>,
    document.body,
  );
}

function Moment({ celebration, onDismiss }: { celebration: Celebration; onDismiss: () => void }) {
  const { copy, insight, team, opponent, nextOpponent } = celebration;
  const tone = insight.outcome;
  const won = tone === "win";
  const reduce = useReducedMotion() ?? false;
  const [paused, setPaused] = useState(false);
  const titleId = useId();
  const messageId = useId();

  useDismissTimer(DURATION_MS[tone], onDismiss, paused);
  useEscape(onDismiss);

  const enter: Transition = reduce
    ? { duration: 0.2, delay: ENTER_DELAY }
    : { type: "spring", stiffness: 260, damping: 24, delay: ENTER_DELAY };

  return (
    <motion.div
      className="fixed inset-0 z-50 overflow-y-auto overscroll-contain"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.3 } }}
      transition={{ duration: 0.3 }}
      data-testid="celebration"
    >
      <div
        aria-hidden="true"
        onClick={onDismiss}
        className="fixed inset-0 bg-black/45 backdrop-blur-[3px] dark:bg-black/75"
      />
      {/* Scrolls instead of clipping on short phones; the bottom space keeps the Undo toast clear. */}
      <div className="pointer-events-none relative flex min-h-full items-center justify-center px-4 pt-6 pb-28 md:p-10">
        <motion.section
          role="status"
          aria-labelledby={titleId}
          aria-describedby={messageId}
          data-theme={won ? "dark" : "light"}
          data-outcome={tone}
          onPointerEnter={() => setPaused(true)}
          onPointerLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget)) setPaused(false);
          }}
          className={cn(
            "pointer-events-auto relative w-full max-w-[34rem] overflow-hidden rounded-xs text-fg shadow-[0_24px_80px_rgb(0_0_0/0.35)]",
            won ? "celebration-stage border" : "bg-pink",
          )}
          initial={reduce ? { opacity: 0 } : { opacity: 0, y: 56, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={reduce ? { opacity: 0 } : { opacity: 0, y: 24, scale: 0.98, transition: { duration: 0.25 } }}
          transition={enter}
        >
          <div className="p-6 md:p-8">
            <div className="flex items-start justify-between gap-4">
              <p className={cn("kicker min-w-0 truncate pt-0.5", !won && "text-black/65")}>{copy.kicker}</p>
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Close"
                className={cn(
                  "-mt-2 -mr-2 inline-flex size-9 shrink-0 items-center justify-center rounded-full transition-colors",
                  won ? "hover:bg-white/10" : "hover:bg-black/[0.06]",
                )}
              >
                <Close size={18} />
              </button>
            </div>

            <Headline id={titleId} text={copy.headline} reduce={reduce} />
            <Reveal delay={0.42} reduce={reduce}>
              <p id={messageId} className={cn("mt-3 t-large", won ? "text-muted" : "text-black/70")}>
                {copy.message}
              </p>
            </Reveal>

            <Reveal delay={0.52} reduce={reduce}>
              <Scoreboard team={team} opponent={opponent} insight={insight} reduce={reduce} />
            </Reveal>

            {insight.form.length > 1 || copy.highlights.length > 0 ? (
              <Reveal delay={0.64} reduce={reduce}>
                <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-3">
                  {insight.form.length > 1 ? <FormStrip form={insight.form} streak={insight.streak} reduce={reduce} /> : null}
                  {copy.highlights.length > 0 ? (
                    <ul className="flex flex-wrap gap-1.5" aria-label="Highlights">
                      {copy.highlights.map((highlight) => (
                        <li
                          key={highlight}
                          className={cn(
                            "inline-flex h-7 items-center rounded-full px-3 t-small",
                            won ? "bg-signal-green text-black" : "bg-black/[0.08] text-black",
                          )}
                        >
                          {highlight}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </div>
              </Reveal>
            ) : null}

            <Reveal delay={0.74} reduce={reduce}>
              <div
                className={cn(
                  "mt-6 flex flex-col gap-4 border-t pt-5 sm:flex-row sm:items-center sm:justify-between",
                  won ? "border-white/15" : "border-black/15",
                )}
              >
                <p className={cn("flex min-w-0 items-center gap-2.5 t-regular", won ? "text-muted" : "text-black/70")}>
                  {nextOpponent ? <Monogram team={nextOpponent} size="sm" /> : null}
                  <span>{copy.nextUp}</span>
                </p>
                <button
                  type="button"
                  onClick={onDismiss}
                  className="inline-flex h-11 shrink-0 items-center justify-center rounded-full bg-inverse-bg px-6 t-medium text-inverse-fg transition-[opacity,transform] duration-300 hover:opacity-85 active:scale-[0.98]"
                >
                  {won ? "Thanks!" : "Got it"}
                </button>
              </div>
            </Reveal>
          </div>

          <span
            aria-hidden="true"
            className="absolute inset-x-0 bottom-0 h-0.5 origin-left bg-current opacity-25 motion-reduce:hidden"
            style={{
              animation: `countdown ${DURATION_MS[tone]}ms linear ${ENTER_DELAY}s forwards`,
              animationPlayState: paused ? "paused" : "running",
            }}
          />
        </motion.section>
      </div>
      {/* In front, click-through: on a phone the card fills the screen, so behind it the show would be hidden. */}
      {won && !reduce ? <Confetti team={team} insight={insight} /> : null}
    </motion.div>
  );
}

/** Word-by-word rise, each word sliding up out of its own clipped line. */
function Headline({ id, text, reduce }: { id: string; text: string; reduce: boolean }) {
  const words = text.split(" ");
  return (
    <h2 id={id} className="mt-5 text-[2.5rem] leading-[1.04] tracking-[-0.035em] md:text-[3.5rem]">
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((word, i) => (
          <span key={i}>
            <span className="-mb-[0.12em] inline-block overflow-hidden pb-[0.12em] align-bottom">
              <motion.span
                className="inline-block"
                initial={reduce ? false : { y: "110%" }}
                animate={{ y: "0%" }}
                transition={{ delay: ENTER_DELAY + 0.1 + i * 0.07, duration: 0.75, ease: EASE_OUT_EXPO }}
              >
                {word}
              </motion.span>
            </span>
            {i < words.length - 1 ? " " : null}
          </span>
        ))}
      </span>
    </h2>
  );
}

function Reveal({ delay, reduce, children }: { delay: number; reduce: boolean; children: ReactNode }) {
  return (
    <motion.div
      initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, filter: "blur(4px)" }}
      animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ delay: ENTER_DELAY + delay, duration: 0.6, ease: EASE_OUT_EXPO }}
    >
      {children}
    </motion.div>
  );
}

/** Your team first, then the opponent — scores count up, the losing side dimmed. */
function Scoreboard({
  team,
  opponent,
  insight,
  reduce,
}: {
  team: Team;
  opponent: Team;
  insight: ResultInsight;
  reduce: boolean;
}) {
  const won = insight.outcome === "win";
  const rows = [
    { team, score: insight.goalsFor, isYou: true, winner: won },
    { team: opponent, score: insight.goalsAgainst, isYou: false, winner: !won },
  ];
  return (
    <dl
      className={cn("mt-6 divide-y border-y", won ? "divide-white/15 border-white/15" : "divide-black/15 border-black/15")}
    >
      {rows.map((row, i) => (
        <div key={row.team.id} className="flex items-center gap-3 py-2.5">
          <Monogram team={row.team} size="md" />
          <dt className="flex min-w-0 flex-1 items-baseline gap-2">
            <span className="truncate t-medium">{row.team.name}</span>
            {row.isYou ? <span className={cn("shrink-0 t-small", won ? "text-muted" : "text-black/60")}>You</span> : null}
          </dt>
          <dd className={cn("t-h3 leading-none tabular", !row.winner && "opacity-45")}>
            <CountUp to={row.score} delay={ENTER_DELAY + 0.62 + i * 0.08} reduce={reduce} />
          </dd>
        </div>
      ))}
    </dl>
  );
}

function CountUp({ to, delay, reduce }: { to: number; delay: number; reduce: boolean }) {
  const value = useMotionValue(reduce ? to : 0);
  const rounded = useTransform(value, (v) => Math.round(v));
  useEffect(() => {
    if (reduce) return;
    const controls = animate(value, to, { delay, duration: 0.9, ease: EASE_OUT_EXPO });
    return () => controls.stop();
  }, [value, to, delay, reduce]);
  return <motion.span>{rounded}</motion.span>;
}

/** The last five results; the run this match extends is drawn solid, the newest pops in. */
function FormStrip({ form, streak, reduce }: { form: Outcome[]; streak: number; reduce: boolean }) {
  const latest = form.at(-1);
  const won = latest === "win";
  return (
    <div className="flex items-center gap-2.5">
      <span className={cn("t-small", won ? "text-muted" : "text-black/60")}>Form</span>
      <span
        className="flex items-center gap-1"
        role="img"
        aria-label={`Last ${form.length}: ${form.map((f) => (f === "win" ? "W" : "L")).join(" ")}`}
      >
        {form.map((outcome, i) => {
          const isLatest = i === form.length - 1;
          const inRun = i >= form.length - streak;
          return (
            <motion.span
              key={i}
              className={cn(
                "inline-block size-3 rounded-[1px]",
                outcome === "win"
                  ? won && inRun
                    ? "bg-signal-green"
                    : "bg-current"
                  : "border border-current opacity-40",
              )}
              initial={reduce || !isLatest ? false : { scale: 0, rotate: -45 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ delay: ENTER_DELAY + 0.95, type: "spring", stiffness: 500, damping: 14 }}
            />
          );
        })}
      </span>
    </div>
  );
}

function Confetti({ team, insight }: { team: Team; insight: ResultInsight }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (!canvas.current) return;
    let stop = () => {};
    const start = setTimeout(() => {
      if (canvas.current) stop = launchConfetti(canvas.current, choreography(insight), palette(team));
    }, ENTER_DELAY * 1000);
    return () => {
      clearTimeout(start);
      stop();
    };
  }, [team, insight]);
  return <canvas ref={canvas} aria-hidden="true" className="pointer-events-none fixed inset-0 size-full" />;
}

/**
 * Cannons from both bottom corners and a pop up top, around the headline.
 * Bigger moments get more: a second volley for a hat-trick, a shower for the title.
 */
function choreography(insight: ResultInsight): Burst[] {
  // A phone gets fewer pieces than a desktop, so the card stays readable through the show.
  const density = Math.min(1, Math.max(0.55, window.innerWidth / 1100));
  const n = (count: number) => Math.round(count * density);
  const volley = (delay: number, count: number): Burst[] => [
    { x: -0.02, y: 1.02, angle: -64, spread: 36, count: n(count), power: 4.6, delay },
    { x: 1.02, y: 1.02, angle: -116, spread: 36, count: n(count), power: 4.6, delay },
  ];
  const bursts: Burst[] = [...volley(0, 70), { x: 0.5, y: 0.3, angle: -90, spread: 360, count: n(40), power: 1.2, delay: 120 }];
  if (insight.streak >= 3 || insight.clinched) bursts.push(...volley(650, 60));
  if (insight.clinched) bursts.push({ x: 0.5, y: -0.06, angle: 90, spread: 150, count: n(140), power: 0.7, delay: 1100 });
  return bursts;
}

/** Heavy on the winners' own colour and Signifly green, a sprinkle of every other team tone. */
function palette(team: Team): string[] {
  const root = getComputedStyle(document.documentElement);
  const token = (name: string) => root.getPropertyValue(name).trim();
  const own = token(`--color-team-${team.color}`);
  const signal = token("--color-signal-green");
  const others = TEAM_COLORS.filter((c) => c !== team.color).map((c) => token(`--color-team-${c}`));
  return [own, own, own, own, signal, signal, "#ffffff", ...others].filter(Boolean);
}

/** Calls `onDone` after `duration` ms spent un-paused — hovering or focusing the card stops the clock. */
function useDismissTimer(duration: number, onDone: () => void, paused: boolean) {
  const remaining = useRef(duration + ENTER_DELAY * 1000);
  const done = useEffectEvent(onDone);
  useEffect(() => {
    if (paused) return;
    const started = performance.now();
    const timer = setTimeout(() => done(), remaining.current);
    return () => {
      clearTimeout(timer);
      remaining.current -= performance.now() - started;
    };
  }, [paused]);
}

function useEscape(onEscape: () => void) {
  const escape = useEffectEvent(onEscape);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") escape();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
