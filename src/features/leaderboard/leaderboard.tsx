"use client";

import { motion } from "motion/react";
import type { TournamentView } from "@/client/hooks/use-tournament-view";
import type { StandingRow, Team, TiebreakReason } from "@/domain";
import { cn } from "@/ui/cn";
import { Triangle } from "@/ui/icons";
import { NumberRoll } from "@/ui/number-roll";
import { Tooltip } from "@/ui/tooltip";
import { TeamLabel } from "../teams/team-label";

export const TIEBREAK_REASON_TEXT: Record<TiebreakReason, string> = {
  head_to_head: "head-to-head",
  goal_difference: "goal difference",
  goals_for: "goals scored",
};

export function describeTiebreak(row: StandingRow, teamsById: Map<string, Team>): string | null {
  if (row.tiebreak && row.tiebreakBehind) {
    const over = teamsById.get(row.tiebreak.over)?.name;
    const under = teamsById.get(row.tiebreakBehind.under)?.name;
    return `Level on points — ahead of ${over} on ${TIEBREAK_REASON_TEXT[row.tiebreak.reason]}, behind ${under} on ${TIEBREAK_REASON_TEXT[row.tiebreakBehind.reason]}.`;
  }
  if (row.tiebreak) {
    return `Level on points with ${teamsById.get(row.tiebreak.over)?.name} — ahead on ${TIEBREAK_REASON_TEXT[row.tiebreak.reason]}.`;
  }
  if (row.tiebreakBehind) {
    return `Level on points with ${teamsById.get(row.tiebreakBehind.under)?.name} — behind on ${TIEBREAK_REASON_TEXT[row.tiebreakBehind.reason]}.`;
  }
  if (row.sharedRank) {
    return "Level on points, head-to-head, goal difference and goals scored.";
  }
  return null;
}

type Variant = "default" | "screen";

const columns: Record<Variant, string> = {
  default:
    "grid-cols-[3.25rem_minmax(0,1fr)_1.6rem_1.6rem_2.25rem] md:grid-cols-[3.5rem_minmax(0,1fr)_1.5rem_1.5rem_1.5rem_2.25rem_2.5rem_4.25rem]",
  // Sized by the table's own width (a container query), so a narrow screen window drops Form, then P and GD.
  screen:
    "grid-cols-[4.5rem_minmax(0,1fr)_2rem_2rem_2.75rem] @lg:grid-cols-[4.5rem_minmax(0,1fr)_2rem_2rem_2rem_2.75rem_2.75rem] @xl:grid-cols-[4.5rem_minmax(0,1fr)_2rem_2rem_2rem_2.75rem_2.75rem_5rem]",
};

/**
 * Leaderboard. Rows are keyed by team and use layout animation, so when a
 * result changes the order, teams visibly slide to their new rank (FLIP).
 */
export function Leaderboard({
  view,
  variant = "default",
  compact = false,
  onTeamClick,
  highlightTeamId,
}: {
  view: TournamentView;
  variant?: Variant;
  /** Tighter vertical spacing on TV when a finished champion banner is also shown. */
  compact?: boolean;
  onTeamClick?: (team: Team) => void;
  /** The viewer's own team, picked out so they find themselves at a glance. */
  highlightTeamId?: string | null;
}) {
  const { standings, movement, progress, teamsById, next, clinched, isFinished } = view;
  const nobodyPlayed = progress.played === 0;
  const full = variant === "screen";
  const hideOnMobile = full ? "@max-lg:hidden" : "max-md:hidden";
  const hideForm = full ? "@max-xl:hidden" : "max-md:hidden";

  return (
    <div role="table" aria-label="Leaderboard" className={cn(full ? cn("@container", compact ? "t-medium" : "t-large") : "t-regular md:t-medium")}>
      <div role="rowgroup">
        <div role="row" className={cn("grid items-end gap-x-2 pb-2.5 t-small text-muted", columns[variant])}>
          <span role="columnheader">#</span>
          <span role="columnheader">Team</span>
          <Abbr label="P" title="Played" className={hideOnMobile} />
          <Abbr label="W" title="Won" />
          <Abbr label="L" title="Lost" />
          <Abbr label="GD" title="Goal difference" className={hideOnMobile} />
          <Abbr label="Pts" title="Points — 3 per win" className="text-fg" />
          <span role="columnheader" className={cn("text-right", hideForm)}>
            Form
          </span>
        </div>
      </div>
      <div role="rowgroup">
        {standings.map((row, index) => {
          const isClinchedLeader = clinched && !isFinished && row.rank === 1 && !row.sharedRank;
          const suffix =
            row.team.id === highlightTeamId
              ? isClinchedLeader
                ? "You · Clinched"
                : "You"
              : isClinchedLeader
                ? "Clinched"
                : undefined;

          return (
            <motion.div
              key={row.team.id}
              layout="position"
              transition={{ layout: { duration: 0.7, ease: [0.22, 1, 0.36, 1] } }}
              role="row"
              className={cn(
                "hairline hairline-soft grid items-center gap-x-2",
                full ? (compact ? "py-[0.35rem]" : "py-[0.55rem]") : "py-3",
                columns[variant],
                onTeamClick && "group cursor-pointer",
                row.team.id === highlightTeamId && "-mx-2 rounded-xs bg-surface px-2",
              )}
              style={{ ["--i" as string]: index }}
              onClick={onTeamClick ? () => onTeamClick(row.team) : undefined}
            >
              <span role="cell" className="flex items-center gap-1">
                <Rank row={row} nobodyPlayed={nobodyPlayed} teamsById={teamsById} />
                <Movement delta={movement.get(row.team.id)} />
              </span>
              <span role="cell" className="min-w-0">
                {onTeamClick ? (
                  <button
                    type="button"
                    className="block w-full min-w-0 text-left"
                    aria-label={`${row.team.name} — team details`}
                  >
                    <TeamLabel
                      team={row.team}
                      size={full && !compact ? "md" : "sm"}
                      nameClassName="hover-line w-fit max-w-full"
                      suffix={suffix}
                    />
                  </button>
                ) : (
                  <TeamLabel team={row.team} size={full && !compact ? "md" : "sm"} suffix={suffix} />
                )}
              </span>
              <Num className={hideOnMobile}>{row.played}</Num>
              <Num>{row.won}</Num>
              <Num>{row.lost}</Num>
              <Num className={hideOnMobile}>{row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference}</Num>
              <span role="cell" className={cn("text-right tabular text-fg", full && !compact ? "t-xl" : "t-large")}>
                <NumberRoll value={row.points} />
              </span>
              <span role="cell" className={cn("flex justify-end", hideForm)}>
                <Form form={row.form} />
              </span>
            </motion.div>
          );
        })}
      </div>
      {nobodyPlayed ? (
        <p className="hairline hairline-soft pt-4 t-small text-muted">
          No matches played yet.
          {next
            ? ` First up: ${teamsById.get(next.homeTeamId)?.name} vs ${teamsById.get(next.awayTeamId)?.name}.`
            : null}
        </p>
      ) : null}
    </div>
  );
}

function Rank({
  row,
  nobodyPlayed,
  teamsById,
}: {
  row: StandingRow;
  nobodyPlayed: boolean;
  teamsById: Map<string, Team>;
}) {
  if (nobodyPlayed) return <span className="text-muted">—</span>;
  const label = `${row.sharedRank ? "=" : ""}${row.rank}`;
  const badge = (
    <span
      className={cn(
        "inline-flex h-[1.6em] min-w-[1.6em] items-center justify-center rounded-xs px-1 tabular",
        row.rank === 1 && "bg-signal-green text-black",
      )}
    >
      {label}
    </span>
  );
  const explanation = describeTiebreak(row, teamsById);
  if (explanation) {
    return (
      <Tooltip content={explanation}>
        <span
          className={cn(
            "cursor-help",
            (row.tiebreak || row.tiebreakBehind) && "underline decoration-dotted underline-offset-4",
          )}
        >
          {badge}
        </span>
      </Tooltip>
    );
  }
  return badge;
}

function Movement({ delta }: { delta?: number }) {
  if (!delta) return null;
  const up = delta > 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-0.5 rounded-full px-1 text-[0.65em] leading-[1.5] tabular animate-blur-fade-in",
        up ? "bg-signal-green text-black" : "bg-surface-2 text-muted",
      )}
      title={`${up ? "Up" : "Down"} ${Math.abs(delta)} since the last result`}
    >
      <Triangle direction={up ? "up" : "down"} />
      {Math.abs(delta)}
    </span>
  );
}

function Form({ form }: { form: StandingRow["form"] }) {
  if (form.length === 0) return <span className="text-muted">—</span>;
  return (
    <span className="flex gap-1" aria-label={`Last ${form.length}: ${form.map((f) => (f === "win" ? "W" : "L")).join(" ")}`}>
      {form.map((outcome, i) => (
        <span
          key={i}
          className={cn(
            "inline-block size-[0.58em] rounded-[1px]",
            outcome === "win" ? "bg-fg" : "border border-fg/35",
          )}
        />
      ))}
    </span>
  );
}

/** Supporting stats (P/W/L/GD) sit in the muted tone so points read as the headline number. */
function Num({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <span role="cell" className={cn("text-right tabular text-muted", className)}>
      {children}
    </span>
  );
}

function Abbr({ label, title, className }: { label: string; title: string; className?: string }) {
  return (
    <span role="columnheader" className={cn("text-right", className)}>
      <abbr title={title} className="no-underline">
        {label}
      </abbr>
    </span>
  );
}
