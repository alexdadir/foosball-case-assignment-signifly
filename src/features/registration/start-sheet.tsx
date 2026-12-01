"use client";

import { matchCount, type SignUpState, type TournamentSnapshot } from "@/domain";
import { Button } from "@/ui/button";
import { Monogram } from "@/ui/monogram";
import { Sheet } from "@/ui/sheet";
import { DeadlineText } from "./sign-up-status";

/** Confirm the draw: who's in, how many matches, and that latecomers can still join. */
export function StartSheet({
  open,
  snapshot,
  state,
  pending,
  onClose,
  onConfirm,
}: {
  open: boolean;
  snapshot: TournamentSnapshot;
  state: SignUpState;
  pending: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const { tournament, teams } = snapshot;
  const matches = matchCount(teams.length, tournament.format.legs);
  const closesAt = tournament.registration?.closesAt ?? null;
  const ordered = [...teams].sort((a, b) => a.seed - b.seed);

  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} kicker={tournament.name} title="Start the tournament?">
      <div className="space-y-7">
        <p className="t-medium">
          The fixtures are drawn: {teams.length} teams, {matches} {matches === 1 ? "match" : "matches"}, first to{" "}
          {tournament.format.targetScore}. Every sign-up page turns into the scoreboard.
        </p>

        <ul className="flex flex-wrap gap-2" aria-label="Teams in the draw">
          {ordered.map((team) => (
            <li key={team.id} className="flex items-center gap-2 rounded-full bg-surface py-1 pr-3.5 pl-1">
              <Monogram team={team} size="sm" />
              <span className="t-regular">{team.name}</span>
            </li>
          ))}
        </ul>

        {state.open ? (
          <p className="rounded-xs bg-surface px-4 py-3 t-regular">
            Sign-ups stay open
            {closesAt ? (
              <>
                {" "}
                until <DeadlineText iso={closesAt} />
              </>
            ) : (
              " until you close them"
            )}
            , with {state.spotsLeft} {state.spotsLeft === 1 ? "spot" : "spots"} left. A team that joins later plays
            everyone: its matches are added to the queue.
          </p>
        ) : null}

        <div className="flex gap-3">
          <Button size="lg" className="flex-1" onClick={onConfirm} disabled={pending}>
            {pending ? "Drawing fixtures…" : "Start tournament"}
          </Button>
          <Button size="lg" variant="outline" onClick={onClose}>
            Not yet
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
