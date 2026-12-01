"use client";

import { useState } from "react";
import type { TournamentView } from "@/client/hooks/use-tournament-view";
import {
  membersLabel,
  previewTeamRemoval,
  type AffectedTeamImpact,
  type Team,
  type TeamRemovalImpact,
  type VoidedMatchSummary,
} from "@/domain";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Input } from "@/ui/field";
import { Check, Triangle } from "@/ui/icons";
import { Monogram } from "@/ui/monogram";
import { Sheet } from "@/ui/sheet";

const REASONS = ["Dropped out", "Unavailable", "Added by mistake"] as const;
const OTHER = "Other";

export type RemoveTeamConfirmation = {
  teamId: string;
  teamName: string;
  playedMatchesRemoved: number;
  expectedVersion: number;
  reason?: string;
};

/**
 * Confirmation sheet for permanently removing a team from an active tournament.
 * Shows the exact domain-derived impact (voided matches, points deducted per
 * opponent, rank & leader shifts) and requires an explicit acknowledgement
 * before enabling the destructive button.
 */
export function RemoveTeamSheet({
  team,
  view,
  pending,
  onClose,
  onConfirm,
}: {
  team: Team | null;
  view: TournamentView;
  pending: boolean;
  onClose: () => void;
  onConfirm: (payload: RemoveTeamConfirmation) => void;
}) {
  const impact = team ? previewTeamRemoval(view, team.id) : null;

  return (
    <Sheet
      open={Boolean(impact)}
      onOpenChange={(open) => {
        if (!open && !pending) onClose();
      }}
      kicker={`Remove team · ${view.tournament.name}`}
      title={impact ? `Remove ${impact.team.name}?` : "Remove team?"}
    >
      {impact ? (
        <RemoveTeamFlow
          key={impact.team.id}
          impact={impact}
          version={view.tournament.version}
          pending={pending}
          onClose={onClose}
          onConfirm={onConfirm}
        />
      ) : null}
    </Sheet>
  );
}

function RemoveTeamFlow({
  impact,
  version,
  pending,
  onClose,
  onConfirm,
}: {
  impact: TeamRemovalImpact;
  version: number;
  pending: boolean;
  onClose: () => void;
  onConfirm: (payload: RemoveTeamConfirmation) => void;
}) {
  const [seenVersion, setSeenVersion] = useState(version);
  const [staleNotice, setStaleNotice] = useState(false);
  const [reason, setReason] = useState<string | null>(null);
  const [otherReason, setOtherReason] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  // If a score or change lands while the scorekeeper is reviewing, update the
  // preview live and reset confirmation so nothing is ever deleted unseen.
  if (version !== seenVersion) {
    setSeenVersion(version);
    setStaleNotice(true);
    setConfirmed(false);
  }

  const { team, teamStanding } = impact;
  const reasonText = reason === OTHER ? otherReason.trim() : reason;
  const canSubmit = impact.canRemove && confirmed && !pending;

  function submit() {
    if (!canSubmit) return;
    onConfirm({
      teamId: team.id,
      teamName: team.name,
      playedMatchesRemoved: impact.playedMatchesRemoved,
      expectedVersion: version,
      reason: reasonText || undefined,
    });
  }

  return (
    <div className="space-y-6">
      {staleNotice ? (
        <div role="alert" className="rounded-xs bg-pink px-4 py-3 text-black animate-blur-fade-in">
          <p className="t-regular">Standings just updated while this sheet was open.</p>
          <p className="t-small opacity-80">Review the updated impact below and confirm again.</p>
        </div>
      ) : null}

      {/* Team identity strip */}
      <div className="flex items-center justify-between gap-4 rounded-xs bg-surface px-4 py-3.5">
        <div className="flex min-w-0 items-center gap-3.5">
          <Monogram team={team} size="lg" />
          <div className="min-w-0">
            <p className="truncate t-large">{team.name}</p>
            <p className="truncate t-small text-muted">{membersLabel(team)}</p>
          </div>
        </div>
        {teamStanding && teamStanding.played > 0 ? (
          <div className="shrink-0 text-right tabular">
            <p className="t-medium">
              #{teamStanding.sharedRank ? "=" : ""}
              {teamStanding.rank} · {teamStanding.points} pts
            </p>
            <p className="t-small text-muted">
              {teamStanding.won}W · {teamStanding.lost}L
            </p>
          </div>
        ) : (
          <p className="shrink-0 t-small text-muted">0 played</p>
        )}
      </div>

      {/* 3-stat impact strip */}
      <dl className="grid grid-cols-3 gap-3 text-center">
        <div className="hairline hairline-soft pt-3">
          <dt className="t-small text-muted">Matches removed</dt>
          <dd className="mt-1 t-xl tabular">{impact.totalMatchesRemoved}</dd>
        </div>
        <div className="hairline hairline-soft pt-3">
          <dt className="t-small text-muted">Results voided</dt>
          <dd className={cn("mt-1 t-xl tabular", impact.playedMatchesRemoved > 0 && "text-red")}>
            {impact.playedMatchesRemoved}
          </dd>
        </div>
        <div className="hairline hairline-soft pt-3">
          <dt className="t-small text-muted">Points removed</dt>
          <dd className={cn("mt-1 t-xl tabular", impact.totalPointsRemoved > 0 && "text-red")}>
            {impact.totalPointsRemoved > 0 ? `−${impact.totalPointsRemoved}` : "0"}
          </dd>
        </div>
      </dl>

      {/* High-level consequences callout */}
      {impact.playedMatchesRemoved === 0 ? (
        <p className="rounded-xs bg-surface px-4 py-3 t-regular text-muted">
          No scores have been entered against <span className="text-fg">{team.name}</span> yet, so nobody loses any
          points. Their {impact.upcomingMatchesRemoved} scheduled{" "}
          {plural(impact.upcomingMatchesRemoved, "match", "matches")} will be removed.
        </p>
      ) : null}

      {impact.leaderChange || impact.completesAllMatches ? (
        <div className="space-y-1.5 rounded-xs bg-pink px-4 py-3 t-regular text-black">
          {impact.leaderChange ? <p>{describeLeaderChange(impact.leaderChange.after)}</p> : null}
          {impact.completesAllMatches ? (
            <p>
              All {impact.remainingMatchesTotal} remaining {plural(impact.remainingMatchesTotal, "match", "matches")}{" "}
              are already played — you&apos;ll be ready to finish the tournament right away.
            </p>
          ) : null}
        </div>
      ) : null}

      {/* Per-team points & standings breakdown */}
      {impact.affectedTeams.length > 0 ? (
        <section aria-label="Points and rank changes">
          <p className="kicker mb-2.5">Points &amp; standings impact</p>
          <ul>
            {impact.affectedTeams.map((row) => (
              <AffectedTeamRow key={row.team.id} row={row} />
            ))}
          </ul>
        </section>
      ) : null}

      {/* Optional reason for public audit log */}
      <fieldset className="hairline hairline-soft pt-5">
        <legend className="kicker mb-2.5">Reason (optional)</legend>
        <div className="flex flex-wrap gap-2">
          {[...REASONS, OTHER].map((option) => {
            const selected = reason === option;
            return (
              <button
                key={option}
                type="button"
                aria-pressed={selected}
                onClick={() => setReason(selected ? null : option)}
                className={cn(
                  "inline-flex h-9 items-center rounded-full px-4 t-regular transition-[background-color,color,transform] duration-150 active:scale-[0.98]",
                  selected ? "bg-inverse-bg text-inverse-fg" : "bg-surface hover:bg-surface-2",
                )}
              >
                {option}
              </button>
            );
          })}
        </div>
        {reason === OTHER ? (
          <Input
            value={otherReason}
            onChange={(e) => setOtherReason(e.target.value)}
            placeholder="A few words for the history"
            maxLength={100}
            autoFocus
            aria-label="Reason for removing team"
            className="mt-2.5"
          />
        ) : null}
        <p className="mt-2.5 t-small text-muted">Recorded in the public tournament history.</p>
      </fieldset>

      {/* Blocked state or explicit acknowledgement checkbox + action buttons */}
      {!impact.canRemove ? (
        <p className="rounded-xs bg-pink px-4 py-3 t-regular text-black">
          {impact.blockedReason === "min_teams"
            ? "This team can't be removed — a tournament needs at least 2 teams."
            : impact.blockedReason === "finished"
              ? "This tournament is finished. Reopen it first if you need to remove a team."
              : "Use sign-up management to remove teams before fixtures are drawn."}
        </p>
      ) : (
        <div className="space-y-4">
          <ConfirmationCheckbox
            checked={confirmed}
            disabled={pending}
            onChange={setConfirmed}
            label={acknowledgementText(impact)}
          />
          <div className="flex gap-3">
            <Button size="lg" variant="danger" className="flex-1" disabled={!canSubmit} onClick={submit}>
              {pending ? "Removing…" : "Remove team"}
            </Button>
            <Button size="lg" variant="outline" onClick={onClose} disabled={pending}>
              Cancel
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

function AffectedTeamRow({ row }: { row: AffectedTeamImpact }) {
  const lostPoints = row.pointsDelta < 0;
  return (
    <li className="hairline hairline-soft flex items-center justify-between gap-3 py-3">
      <div className="flex min-w-0 items-center gap-2.5">
        <Monogram team={row.team} size="xs" />
        <div className="min-w-0">
          <p className="truncate t-regular">{row.team.name}</p>
          <p className="truncate t-small text-muted tabular">{describeVoidedMatches(row.voidedMatches)}</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2.5 text-right tabular">
        {row.rankDelta !== null && row.rankDelta !== 0 ? (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[0.7rem] leading-none",
              row.rankDelta > 0 ? "bg-signal-green text-black" : "bg-surface-2 text-muted",
            )}
            title={`Moves from #${row.rankBefore} to #${row.rankAfter}`}
          >
            <Triangle direction={row.rankDelta > 0 ? "up" : "down"} />
            {Math.abs(row.rankDelta)}
          </span>
        ) : null}
        <div>
          <p className={cn("t-regular", lostPoints ? "text-red" : "text-muted")}>
            {lostPoints ? `${row.pointsDelta} pts` : "0 pts"}
          </p>
          <p className="t-small text-muted">
            {lostPoints ? `${row.pointsBefore} → ${row.pointsAfter}` : "loss cleared"}
          </p>
        </div>
      </div>
    </li>
  );
}

export function ConfirmationCheckbox({
  checked,
  disabled,
  onChange,
  label,
}: {
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <label
      className={cn(
        "relative flex cursor-pointer items-start gap-3.5 rounded-xs border px-4 py-3.5 transition-colors",
        checked ? "border-fg bg-surface" : "border-fg/15 bg-surface/60 hover:border-fg/35",
        disabled && "pointer-events-none opacity-60",
      )}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={cn(
          "mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-[3px] border transition-colors",
          "peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-fg",
          checked ? "border-inverse-bg bg-inverse-bg text-inverse-fg" : "border-fg/35 bg-bg",
        )}
      >
        {checked ? <Check size="0.8em" /> : null}
      </span>
      <span className="t-regular leading-snug">{label}</span>
    </label>
  );
}

function describeVoidedMatches(matches: VoidedMatchSummary[]): string {
  if (matches.length === 1) {
    const [m] = matches;
    return m.outcome === "win" ? `Beat them ${m.goalsFor}–${m.goalsAgainst}` : `Lost ${m.goalsFor}–${m.goalsAgainst}`;
  }
  return matches
    .map((m) => `${m.outcome === "win" ? "Won" : "Lost"} ${m.goalsFor}–${m.goalsAgainst}`)
    .join(" · ");
}

function describeLeaderChange(after: Team[]): string {
  if (after.length === 0) return "No leader will remain — every remaining match is unplayed.";
  if (after.length === 1) return `The lead changes: ${after[0].name} move into 1st place.`;
  return `The lead changes: ${after.map((t) => t.name).join(" & ")} will share 1st place.`;
}

function acknowledgementText(impact: TeamRemovalImpact): string {
  if (impact.playedMatchesRemoved > 0 && impact.totalPointsRemoved > 0) {
    return `I understand ${impact.playedMatchesRemoved} played ${plural(impact.playedMatchesRemoved, "result")} and ${impact.totalPointsRemoved} ${plural(impact.totalPointsRemoved, "point")} will be permanently removed. This can't be undone.`;
  }
  if (impact.playedMatchesRemoved > 0) {
    return `I understand ${impact.playedMatchesRemoved} played ${plural(impact.playedMatchesRemoved, "result")} against ${impact.team.name} will be permanently removed. This can't be undone.`;
  }
  return `I understand ${impact.team.name} and their ${impact.upcomingMatchesRemoved} scheduled ${plural(impact.upcomingMatchesRemoved, "match", "matches")} will be permanently removed. This can't be undone.`;
}

function plural(n: number, one: string, many = `${one}s`) {
  return n === 1 ? one : many;
}
