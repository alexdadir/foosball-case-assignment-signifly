"use client";

import { useState } from "react";
import type { TournamentView } from "@/client/hooks/use-tournament-view";
import type { Match, MatrixCell } from "@/domain";
import { cn } from "@/ui/cn";
import { Monogram } from "@/ui/monogram";

type Variant = "default" | "screen";

/**
 * The results grid from the brief, read from the row team's perspective.
 * Desktop hover draws a crosshair through the row and column so an 8×8 grid
 * stays easy to read; new results flash in (signifly.com's `flash`).
 */
export function ResultsMatrix({
  view,
  variant = "default",
  onSelectMatch,
  canEdit = false,
}: {
  view: TournamentView;
  variant?: Variant;
  onSelectMatch?: (match: Match) => void;
  canEdit?: boolean;
}) {
  const { matrix, teams, matches } = view;
  const [hover, setHover] = useState<{ row: number; col: number } | null>(null);
  // Versions at first render: anything newer than this arrived live and should flash.
  const [baseline] = useState(() => new Map(matches.map((m) => [m.id, m.version])));
  const screen = variant === "screen";
  const cellSize = screen ? "h-[3.1rem] min-w-[3.3rem]" : "h-12 min-w-[3.1rem] md:h-[3.25rem]";

  return (
    <div className="no-scrollbar -mx-[var(--site-gutter)] overflow-x-auto px-[var(--site-gutter)] lg:mx-0 lg:px-0">
      <table
        className={cn("w-full border-collapse tabular", screen ? "t-large" : "t-regular md:t-medium")}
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
              <span className="hidden md:inline">Row team scores first</span>
            </th>
            {teams.map((team, col) => (
              <th
                key={team.id}
                scope="col"
                className={cn("px-0.5 pb-3 align-bottom transition-opacity", hover && hover.col !== col && "opacity-40")}
              >
                <span className="flex justify-center">
                  <Monogram team={team} size={screen ? "md" : "sm"} />
                </span>
                <span className="sr-only">{team.name}</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {matrix.map((row, rowIndex) => (
            <tr key={row.team.id}>
              <th
                scope="row"
                className={cn(
                  "sticky left-0 z-10 bg-bg pr-3 text-left transition-[opacity,background-color] duration-300",
                  hover && hover.row !== rowIndex && "opacity-40",
                )}
              >
                <span className="flex items-center gap-2.5">
                  <Monogram team={row.team} size={screen ? "md" : "sm"} className="md:hidden" />
                  <span
                    className={cn(
                      "block truncate",
                      screen ? "max-w-[11rem]" : "max-w-[6.5rem] md:max-w-[9rem] xl:max-w-[11rem]",
                    )}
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
                      fresh={"match" in cell && cell.match.version > (baseline.get(cell.match.id) ?? 0)}
                      onSelect={onSelectMatch}
                      canEdit={canEdit}
                      className={cellSize}
                    />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Cell({
  cell,
  highlighted,
  rowName,
  colName,
  fresh,
  onSelect,
  canEdit,
  className,
}: {
  cell: MatrixCell;
  highlighted: boolean;
  rowName: string;
  colName: string;
  fresh: boolean;
  onSelect?: (match: Match) => void;
  canEdit: boolean;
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
          highlighted ? "bg-surface-2" : "bg-surface/60",
          interactive && "hover:bg-surface-2",
        )}
      >
        {cell.isNext ? (
          <span className="absolute inset-0 rounded-xs outline outline-1 -outline-offset-1 outline-fg motion-safe:animate-soft-pulse" />
        ) : null}
        <span className={cn(canEdit && "group-hover:hidden")}>{cell.isNext ? "next" : "–"}</span>
        {canEdit ? <span className="hidden text-fg group-hover:inline">+</span> : null}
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
