"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import type { Team } from "@/domain";
import { cn } from "@/ui/cn";
import { Monogram } from "@/ui/monogram";

/**
 * Who's in, in sign-up order, with the open spots still to fill. Teams that
 * sign up while you watch slide in with a green flash.
 */
export function Roster({
  teams,
  maxTeams,
  mine = [],
  variant = "default",
  actions,
  emptyLabel = "Open spot",
}: {
  teams: Team[];
  maxTeams: number;
  /** Teams this browser signed up, marked "You". */
  mine?: string[];
  variant?: "default" | "screen";
  actions?: (team: Team) => ReactNode;
  emptyLabel?: string;
}) {
  const reduce = useReducedMotion();
  const ordered = [...teams].sort((a, b) => a.seed - b.seed);
  const open = Math.max(0, maxTeams - ordered.length);
  const screen = variant === "screen";

  return (
    <ol
      className={cn(screen && "grid grid-flow-col grid-cols-2 gap-x-[2.5vw]")}
      // On the TV, read down the first column, then the second.
      style={screen ? { gridTemplateRows: `repeat(${Math.ceil(maxTeams / 2)}, auto)` } : undefined}
    >
      <AnimatePresence initial={false}>
        {ordered.map((team, i) => (
          <motion.li
            key={team.id}
            layout={!reduce}
            initial={reduce ? false : { opacity: 0, y: -8, backgroundColor: "rgb(152 254 0 / 0.32)" }}
            animate={{ opacity: 1, y: 0, backgroundColor: "rgb(152 254 0 / 0)" }}
            exit={{ opacity: 0, transition: { duration: 0.2 } }}
            transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1], backgroundColor: { duration: 2.4 } }}
            className={cn(
              "hairline hairline-soft flex items-center",
              screen ? "gap-5 py-[1.6vh]" : "gap-3 py-3.5",
            )}
            style={{ ["--i" as string]: i }}
          >
            <span className={cn("shrink-0 text-muted tabular", screen ? "w-6 t-regular" : "w-5 t-small")}>
              {i + 1}
            </span>
            <Monogram team={team} size={screen ? "lg" : "md"} />
            <div className="min-w-0 flex-1">
              <p className={cn("flex items-center gap-2", screen ? "t-xl" : "t-medium")}>
                <span className="truncate">{team.name}</span>
                {mine.includes(team.id) ? (
                  <span className="shrink-0 rounded-full bg-signal-green px-2 py-px t-small text-black">You</span>
                ) : null}
              </p>
              <p className={cn("truncate text-muted", screen ? "t-regular" : "t-small")}>
                {team.members.join(" & ")}
              </p>
            </div>
            {actions ? <div className="flex shrink-0 items-center gap-1">{actions(team)}</div> : null}
          </motion.li>
        ))}
      </AnimatePresence>
      {Array.from({ length: open }, (_, i) => (
        <li
          key={`open-${i}`}
          className={cn(
            "hairline hairline-soft flex items-center text-muted",
            screen ? "gap-5 py-[1.6vh]" : "gap-3 py-3.5",
          )}
          style={{ ["--i" as string]: ordered.length + i }}
        >
          <span className={cn("shrink-0 tabular opacity-60", screen ? "w-6 t-regular" : "w-5 t-small")}>
            {ordered.length + i + 1}
          </span>
          <span
            aria-hidden="true"
            className={cn("shrink-0 rounded-xs border border-dashed border-fg/25", screen ? "size-12" : "size-9")}
          />
          <span className={cn(screen ? "t-large" : "t-regular", "opacity-70")}>{emptyLabel}</span>
        </li>
      ))}
    </ol>
  );
}
