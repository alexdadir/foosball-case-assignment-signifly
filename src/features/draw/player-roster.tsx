"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import type { Player } from "@/domain";
import { cn } from "@/ui/cn";
import { Initials } from "./draw-board";

/**
 * Who's on the list for the draw, in sign-up order. New names slide in with
 * a green flash, like teams do. Open spots are summed up in one line rather
 * than listed: up to sixteen empty rows would drown the names.
 */
export function PlayerRoster({
  players,
  capacity,
  mine = [],
  variant = "default",
  actions,
}: {
  players: Player[];
  capacity: number;
  /** Players this browser signed up, marked "You". */
  mine?: string[];
  variant?: "default" | "screen";
  actions?: (player: Player) => ReactNode;
}) {
  const reduce = useReducedMotion();
  const ordered = [...players].sort((a, b) => a.seed - b.seed);
  const open = Math.max(0, capacity - ordered.length);
  const screen = variant === "screen";

  return (
    <div>
      <ol
        className={cn(screen && "grid grid-flow-col grid-cols-2 gap-x-[2.5vw]")}
        // On the TV, read down the first column, then the second.
        style={screen ? { gridTemplateRows: `repeat(${Math.max(1, Math.ceil(ordered.length / 2))}, auto)` } : undefined}
      >
        <AnimatePresence initial={false}>
          {ordered.map((player, i) => (
            <motion.li
              key={player.id}
              layout={!reduce}
              initial={reduce ? false : { opacity: 0, y: -8, backgroundColor: "rgb(152 254 0 / 0.32)" }}
              animate={{ opacity: 1, y: 0, backgroundColor: "rgb(152 254 0 / 0)" }}
              exit={{ opacity: 0, transition: { duration: 0.2 } }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1], backgroundColor: { duration: 2.4 } }}
              className={cn("hairline hairline-soft flex items-center", screen ? "gap-5 py-[1.3vh]" : "gap-3 py-3")}
            >
              <span className={cn("shrink-0 text-muted tabular", screen ? "w-8 t-regular" : "w-5 t-small")}>{i + 1}</span>
              <Initials name={player.name} size={screen ? "lg" : "md"} />
              <p className={cn("flex min-w-0 flex-1 items-center gap-2", screen ? "t-xl" : "t-medium")}>
                <span className="truncate">{player.name}</span>
                {mine.includes(player.id) ? (
                  <span className="shrink-0 rounded-full bg-signal-green px-2 py-px t-small text-black">You</span>
                ) : null}
              </p>
              {actions ? <div className="flex shrink-0 items-center gap-1">{actions(player)}</div> : null}
            </motion.li>
          ))}
        </AnimatePresence>
      </ol>
      {open > 0 ? (
        <p
          className={cn(
            "hairline hairline-soft flex items-center text-muted",
            screen ? "gap-5 py-[1.3vh] t-large" : "gap-3 py-3 t-regular",
          )}
        >
          <span className={cn("shrink-0", screen ? "w-8" : "w-5")} />
          <span
            aria-hidden="true"
            className={cn("shrink-0 rounded-full border border-dashed border-fg/25", screen ? "size-12" : "size-9")}
          />
          <span className="opacity-80">
            {open} {open === 1 ? "spot" : "spots"} open
          </span>
        </p>
      ) : null}
    </div>
  );
}

/**
 * How full the draw is, one segment per spot, grouped in twos: you can see
 * the teams forming as the list fills up, before anyone knows who's with whom.
 */
export function PlayerMeter({
  count,
  capacity,
  className,
}: {
  count: number;
  capacity: number;
  className?: string;
}) {
  const pairs = Math.ceil(capacity / 2);
  return (
    <div role="img" aria-label={`${count} of ${capacity} spots taken`} className={cn("flex gap-1.5", className)}>
      {Array.from({ length: pairs }, (_, pair) => (
        <span key={pair} className="flex flex-1 gap-0.5">
          {[0, 1].map((seat) => {
            const filled = pair * 2 + seat < count;
            return (
              <span
                key={seat}
                className={cn(
                  "h-1.5 flex-1 transition-colors duration-700",
                  seat === 0 ? "rounded-l-full" : "rounded-r-full",
                  filled ? "bg-fg" : "bg-fg/12 dark:bg-fg/20",
                )}
              />
            );
          })}
        </span>
      ))}
    </div>
  );
}
