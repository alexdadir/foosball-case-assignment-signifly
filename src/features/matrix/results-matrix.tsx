"use client";

import { useEffect, useRef, useState } from "react";
import type { TournamentView } from "@/client/hooks/use-tournament-view";
import type { Match, MatrixCell } from "@/domain";
import { cn } from "@/ui/cn";
import { Monogram } from "@/ui/monogram";

type Variant = "default" | "screen";

/**
 * The results grid from the brief, read from the row team's perspective.
 *
 * - Both row and column headers carry each team's coloured monogram so an
 *   8×8 grid reads effortlessly at a glance (including from 5 m on a TV).
 * - Desktop hover draws a crosshair through the row and column.
 * - Live updates flash briefly and then settle (never re-flashing on tab switches).
 */
export function ResultsMatrix({
  view,
  variant = "default",
  compact = false,
  highlightTeamId = null,
  onSelectMatch,
  canEnter = false,
}: {
  view: TournamentView;
  variant?: Variant;
  compact?: boolean;
  highlightTeamId?: string | null;
  onSelectMatch?: (match: Match) => void;
  /** Whether clicking an unplayed cell enters a score directly. */
  canEnter?: boolean;
}) {
  const { matrix, teams, matches } = view;
  const [hover, setHover] = useState<{ row: number; col: number } | null>(null);
  const freshIds = useFreshMatches(matches);
  const screen = variant === "screen";
  const cellSize = screen
    ? compact
      ? "h-[2.45rem] min-w-[3.1rem]"
      : "h-[3rem] min-w-[3.2rem]"
    : "h-11 min-w-[2.95rem] md:h-12";

  return (
    <div
      className={cn(
        // Relative so the absolutely positioned screen-reader labels are clipped too, not widening the page.
        "no-scrollbar relative overflow-x-auto",
        // Scrolls edge to edge when it doesn't fit, bleeding into the page's side padding.
        screen
          ? "-mx-4 px-4 sm:-mx-6 sm:px-6 xl:mx-0 xl:px-0"
          : "-mx-[var(--site-gutter)] px-[var(--site-gutter)] lg:mx-0 lg:px-0",
      )}
    >
      <table
        className={cn("w-full border-collapse tabular", screen ? (compact ? "t-medium" : "t-large") : "t-regular")}
        onMouseLeave={() => setHover(null)}
      >
        <caption className="sr-only">
          Results grid. Each cell shows the row team&apos;s score first.
        </caption>
        <thead>
          <tr>
            <th
              scope="col"
              className="sticky left-0 z-10 bg-bg pb-3 text-left align-bottom t-small text-muted transition-colors duration-300"
            >
              <span className="hidden md:inline">Row scores first</span>
            </th>
            {teams.map((team, col) => (
              <th
                key={team.id}
                scope="col"
                className={cn("px-0.5 pb-3 align-bottom transition-opacity", hover && hover.col !== col && "opacity-40")}
              >
                <span className="flex justify-center">
                  <Monogram team={team} size={screen && !compact ? "md" : "sm"} />
                </span>
                <span className="sr-only">{team.name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrix.map((row, rowIndex) => {
            const isMine = row.team.id === highlightTeamId;
            return (
              <tr key={row.team.id}>
                <th
                  scope="row"
                  className={cn(
                    "sticky left-0 z-10 bg-bg pr-2.5 text-left transition-[opacity,background-color] duration-300",
                    hover && hover.row !== rowIndex && "opacity-40",
                  )}
                >
                  <span
                    className={cn(
                      "flex items-center gap-2 rounded-xs py-1 pr-1.5",
                      isMine && "bg-surface pl-1",
                    )}
                  >
                    <Monogram team={row.team} size={screen && !compact ? "sm" : "xs"} />
                    <span
                      className={cn(
                        "block truncate",
                        screen ? "max-w-[6.5rem] sm:max-w-[9.5rem]" : "max-w-[5.75rem] sm:max-w-[7.5rem] xl:max-w-[8.25rem]",
                      )}
                      title={row.team.name}
                    >
                      {row.team.name}
                    </span>
                  </span>
                </th>
                {row.cells.map((cell, colIndex) => {
                  const inCross = hover !== null && (hover.row === rowIndex || hover.col === colIndex);
                  return (
                    <td
                      key={colIndex}
                      className={cn("p-0.5", cellSize)}
                      onMouseEnter={() => setHover({ row: rowIndex, col: colIndex })}
                    >
                      <Cell
                        cell={cell}
                        highlighted={inCross}
                        rowName={row.team.name}
                        colName={teams[colIndex].name}
                        fresh={"match" in cell && freshIds.has(cell.match.id)}
                        onSelect={onSelectMatch}
                        canEnter={canEnter}
                        screen={screen}
                        className={cellSize}
                      />
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Tracks matches whose version bumped after initial render, clearing after the flash finishes. */
function useFreshMatches(matches: Match[]): Set<string> {
  const seenRef = useRef<Map<string, number> | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    const prev = seenRef.current;
    const next = new Map(matches.map((m) => [m.id, m.version]));
    seenRef.current = next;
    if (!prev) return;

    const changed = matches.filter((m) => m.version > (prev.get(m.id) ?? m.version)).map((m) => m.id);
    if (changed.length === 0) return;

    setFresh((curr) => new Set([...curr, ...changed]));
    const timer = setTimeout(() => {
      setFresh((curr) => {
        const copy = new Set(curr);
        for (const id of changed) copy.delete(id);
        return copy;
      });
    }, 3400);
    return () => clearTimeout(timer);
  }, [matches]);

  return fresh;
}

function Cell({
  cell,
  highlighted,
  rowName,
  colName,
  fresh,
  onSelect,
  canEnter,
  screen,
  className,
}: {
  cell: MatrixCell;
  highlighted: boolean;
  rowName: string;
  colName: string;
  fresh: boolean;
  onSelect?: (match: Match) => void;
  canEnter: boolean;
  screen: boolean;
  className: string;
}) {
  const base = cn(
    "relative flex w-full items-center justify-center rounded-xs transition-colors duration-200",
    className,
  );

  if (cell.kind === "self" || cell.kind === "empty") {
    return <div className={cn(base, "hatch text-fg/60")} aria-label={cell.kind === "self" ? "—" : "No match"} />;
  }

  const interactive = Boolean(onSelect);
  const Tag = interactive ? "button" : "div";

  if (cell.kind === "pending") {
    return (
      <Tag
        {...(interactive ? { type: "button" as const, onClick: () => onSelect!(cell.match) } : {})}
        aria-label={`${rowName} vs ${colName}: not played yet${cell.isNext ? " — next up" : ""}`}
        className={cn(
          base,
          "group text-muted",
          cell.isNext
            ? screen
              ? "bg-signal-green/10 text-signal-green"
              : "bg-surface text-fg"
            : highlighted
              ? "bg-surface-2"
              : "bg-surface/60",
          interactive && "hover:bg-surface-2 hover:text-fg",
        )}
      >
        {cell.isNext ? (
          <span
            className={cn(
              "absolute inset-0 rounded-xs outline outline-1 -outline-offset-1 motion-safe:animate-soft-pulse",
              screen ? "outline-signal-green" : "outline-fg",
            )}
          />
        ) : null}
        <span className={cn(canEnter && "group-hover:hidden")}>{cell.isNext ? "next" : "–"}</span>
        {canEnter ? <span className="hidden text-fg group-hover:inline">+</span> : null}
      </Tag>
    );
  }

  const win = cell.outcome === "win";
  return (
    <Tag
      {...(interactive ? { type: "button" as const, onClick: () => onSelect!(cell.match) } : {})}
      aria-label={`${rowName} ${cell.goalsFor}, ${colName} ${cell.goalsAgainst} — ${win ? "win" : "loss"}`}
      className={cn(
        base,
        win
          ? "bg-inverse-bg text-inverse-fg"
          : cn("text-muted", highlighted ? "bg-surface-2" : "bg-surface"),
        interactive && (win ? "hover:opacity-80" : "hover:text-fg"),
      )}
    >
      <span className="whitespace-nowrap">
        {cell.goalsFor}–{cell.goalsAgainst}
      </span>
      {cell.match.editCount > 0 ? (
        <span
          className="absolute top-1 right-1 size-1.5 rounded-full bg-dot-yellow ring-1 ring-black/20"
          title="Edited — see the match history"
        />
      ) : null}
      {fresh ? (
        <span
          key={cell.match.version}
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 rounded-xs bg-signal-green mix-blend-difference animate-flash"
        />
      ) : null}
    </Tag>
  );
}
