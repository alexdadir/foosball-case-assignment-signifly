"use client";

import { useState } from "react";
import { computeStandings, type TournamentSnapshot } from "@/domain";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Sheet } from "@/ui/sheet";
import { ConfirmationCheckbox } from "./remove-team-sheet";

const STATUS_LABELS = {
  registration: "Sign-ups open",
  active: "Live",
  finished: "Finished",
} as const;

/**
 * Confirmation sheet for permanently deleting an entire tournament in any
 * phase (sign-ups, live, or finished). Shows exact counts of what will be
 * lost, protects against stale state, and requires an explicit checkbox.
 */
export function DeleteTournamentSheet({
  open,
  snapshot,
  pending,
  onClose,
  onConfirm,
}: {
  open: boolean;
  snapshot: TournamentSnapshot;
  pending: boolean;
  onClose: () => void;
  onConfirm: (payload: { expectedVersion: number; tournamentName: string }) => void;
}) {
  return (
    <Sheet
      open={open}
      onOpenChange={(isOpen) => {
        if (!isOpen && !pending) onClose();
      }}
      kicker="Delete tournament"
      title={`Delete ${snapshot.tournament.name}?`}
    >
      {open ? (
        <DeleteTournamentFlow
          key={snapshot.tournament.id}
          snapshot={snapshot}
          pending={pending}
          onClose={onClose}
          onConfirm={onConfirm}
        />
      ) : null}
    </Sheet>
  );
}

function DeleteTournamentFlow({
  snapshot,
  pending,
  onClose,
  onConfirm,
}: {
  snapshot: TournamentSnapshot;
  pending: boolean;
  onClose: () => void;
  onConfirm: (payload: { expectedVersion: number; tournamentName: string }) => void;
}) {
  const { tournament, teams, matches } = snapshot;
  const [seenVersion, setSeenVersion] = useState(tournament.version);
  const [staleNotice, setStaleNotice] = useState(false);
  const [confirmed, setConfirmed] = useState(false);

  if (tournament.version !== seenVersion) {
    setSeenVersion(tournament.version);
    setStaleNotice(true);
    setConfirmed(false);
  }

  const playedCount = matches.filter((m) => m.result !== null).length;
  const format = `${tournament.format.legs === 2 ? "Double" : "Single"} round-robin · first to ${tournament.format.targetScore}`;
  const leaders =
    tournament.status !== "registration" && playedCount > 0
      ? computeStandings(teams, matches, tournament.format).filter((r) => r.rank === 1)
      : [];
  const leaderNames = leaders.map((l) => l.team.name).join(" & ");

  const canSubmit = confirmed && !pending;

  return (
    <div className="space-y-6">
      {staleNotice ? (
        <div role="alert" className="rounded-xs bg-pink px-4 py-3 text-black animate-blur-fade-in">
          <p className="t-regular">This tournament was just updated while this sheet was open.</p>
          <p className="t-small opacity-80">Review the latest counts below and confirm again.</p>
        </div>
      ) : null}

      <div className="rounded-xs bg-surface px-4 py-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="t-large">{tournament.name}</p>
          <span className="rounded-full bg-surface-2 px-2.5 py-0.5 t-small text-muted">
            {STATUS_LABELS[tournament.status]}
          </span>
        </div>
        <p className="mt-1 t-small text-muted">{format}</p>
      </div>

      <dl className="grid grid-cols-3 gap-3 text-center">
        <div className="hairline hairline-soft pt-3">
          <dt className="t-small text-muted">Teams</dt>
          <dd className="mt-1 t-xl tabular">{teams.length}</dd>
        </div>
        <div className="hairline hairline-soft pt-3">
          <dt className="t-small text-muted">Matches</dt>
          <dd className="mt-1 t-xl tabular">{matches.length}</dd>
        </div>
        <div className="hairline hairline-soft pt-3">
          <dt className="t-small text-muted">Played results</dt>
          <dd className={cn("mt-1 t-xl tabular", playedCount > 0 && "text-red")}>{playedCount}</dd>
        </div>
      </dl>

      <div className="space-y-1.5 rounded-xs bg-pink px-4 py-3 t-regular text-black">
        <p>
          This permanently deletes the tournament, every team, every match result, and the entire history. All shared
          links and TV info-screens will stop working.
        </p>
        {leaders.length > 0 ? (
          <p className="t-small opacity-85">
            {tournament.status === "finished"
              ? `Finished tournament — ${leaderNames} (${leaders[0].points} pts) were crowned ${leaders.length > 1 ? "co-champions" : "champions"}.`
              : `Currently in progress — ${leaderNames} lead with ${leaders[0].points} pts.`}
          </p>
        ) : null}
      </div>

      <div className="space-y-4">
        <ConfirmationCheckbox
          checked={confirmed}
          disabled={pending}
          onChange={setConfirmed}
          label={acknowledgementText(tournament.name, teams.length, playedCount)}
        />
        <div className="flex gap-3">
          <Button
            size="lg"
            variant="danger"
            className="flex-1"
            disabled={!canSubmit}
            onClick={() => onConfirm({ expectedVersion: tournament.version, tournamentName: tournament.name })}
          >
            {pending ? "Deleting…" : "Delete tournament"}
          </Button>
          <Button size="lg" variant="outline" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
        </div>
      </div>
    </div>
  );
}

function acknowledgementText(name: string, teamCount: number, playedCount: number): string {
  if (playedCount > 0) {
    return `I understand “${name}”, all ${teamCount} ${plural(teamCount, "team")}, and all ${playedCount} played ${plural(playedCount, "result")} will be permanently deleted. This can't be undone.`;
  }
  if (teamCount > 0) {
    return `I understand “${name}” and all ${teamCount} ${plural(teamCount, "team")} will be permanently deleted. This can't be undone.`;
  }
  return `I understand “${name}” will be permanently deleted. This can't be undone.`;
}

function plural(n: number, one: string, many = `${one}s`) {
  return n === 1 ? one : many;
}
