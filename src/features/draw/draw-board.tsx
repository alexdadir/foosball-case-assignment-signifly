"use client";

import { LayoutGroup, motion, useReducedMotion } from "motion/react";
import { useId } from "react";
import { colorForIndex, resolveTeamNames, uniqueShortNames } from "@/domain";
import { cn } from "@/ui/cn";
import { Monogram } from "@/ui/monogram";

export type DrawPlayer = { id: string; name: string };

/** A random number in [0, 1) from the browser's crypto source: a fairer shuffle than `Math.random`. */
export function cryptoRandom(): number {
  const buffer = new Uint32Array(1);
  crypto.getRandomValues(buffer);
  return buffer[0] / 2 ** 32;
}

/**
 * The draw, as it'll look on the scoreboard: one card per team with its
 * tile, name and players. Every name keeps its identity across shuffles, so
 * on "Shuffle again" each one visibly flies to its new team, which makes the
 * randomness something you can watch rather than take on trust.
 */
export function DrawBoard({
  teams,
  round,
  className,
}: {
  teams: DrawPlayer[][];
  /** Bumped on every shuffle; cards pop in a wave to mark the new draw. */
  round: number;
  className?: string;
}) {
  const group = useId();
  const reduce = useReducedMotion();
  const names = resolveTeamNames(teams.map((t) => ({ members: t.map((p) => p.name) })));
  const shortNames = uniqueShortNames(names);

  return (
    <LayoutGroup id={group}>
      <ol className={cn("grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2", className)} aria-live="polite">
        {teams.map((members, i) => {
          const team = { name: names[i], shortName: shortNames[i], color: colorForIndex(i) };
          return (
            <motion.li
              key={i}
              layout={!reduce}
              initial={reduce ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1], delay: reduce ? 0 : i * 0.04 }}
              className="rounded-xs bg-surface p-4"
              aria-label={`Team ${i + 1}: ${members.map((p) => p.name).join(" and ")}`}
            >
              <div className="flex items-center gap-3">
                <motion.span
                  key={`${round}-${team.shortName}`}
                  initial={reduce ? false : { scale: 0.6, rotate: -10 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: "spring", stiffness: 380, damping: 16, delay: reduce ? 0 : 0.15 + i * 0.05 }}
                  className="inline-flex"
                >
                  <Monogram team={team} size="md" />
                </motion.span>
                <div className="min-w-0">
                  <p className="t-small text-muted">Team {i + 1}</p>
                  <p className="truncate t-medium">{team.name}</p>
                </div>
              </div>
              <ul className="mt-3 space-y-1.5">
                {members.map((player) => (
                  <motion.li
                    key={player.id}
                    layoutId={reduce ? undefined : `${group}-${player.id}`}
                    transition={{ type: "spring", stiffness: 300, damping: 30 }}
                    className="flex items-center gap-2.5 rounded-full bg-bg py-1.5 pr-3 pl-1.5"
                  >
                    <Initials name={player.name} />
                    <span className="min-w-0 truncate t-regular">{player.name}</span>
                  </motion.li>
                ))}
                {members.length === 1 ? (
                  <li className="flex items-center gap-2.5 rounded-full border border-dashed border-fg/25 py-1.5 pr-3 pl-1.5 text-muted">
                    <span aria-hidden="true" className="inline-flex size-6 items-center justify-center t-small">
                      –
                    </span>
                    <span className="t-small">Plays solo</span>
                  </li>
                ) : null}
              </ul>
            </motion.li>
          );
        })}
      </ol>
    </LayoutGroup>
  );
}

/** "Freja Holm" → "FH" in a small circle: a person, where a team gets a coloured square. */
export function Initials({
  name,
  size = "sm",
  className,
}: {
  name: string;
  size?: "sm" | "md" | "lg" | "xl";
  className?: string;
}) {
  const letters = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
  return (
    <span
      aria-hidden="true"
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-full border border-fg/20 leading-none tabular",
        size === "sm" && "size-6 text-[0.6rem]",
        size === "md" && "size-9 text-[0.75rem]",
        size === "lg" && "size-12 text-[0.95rem]",
        size === "xl" && "size-20 text-[1.6rem]",
        className,
      )}
    >
      {letters || "?"}
    </span>
  );
}
