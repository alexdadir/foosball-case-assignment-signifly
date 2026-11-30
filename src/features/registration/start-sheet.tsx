"use client";

import { matchCount, type SignUpState, type TournamentSnapshot } from "@/domain";
import { Button } from "@/ui/button";
import { Monogram } from "@/ui/monogram";
import { Sheet } from "@/ui/sheet";
import { DeadlineText } from "./sign-up-status";

/** Confirm the draw: who's in, how many matches, and that it can still be undone for a while. */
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
          Sign-ups close and the fixtures are drawn: {teams.length} teams, {matches}{" "}
          {matches === 1 ? "match" : "matches"}, first to {tournament.format.targetScore}. Every sign-up page turns into
          the scoreboard.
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
          <p className="rounded-xs bg-pink px-4 py-3 t-regular text-black">
            {closesAt ? (
              <>
                Sign-ups were open until <DeadlineText iso={closesAt} />. They close now
              </>
            ) : (
              "Sign-ups close now"
            )}
            {state.spotsLeft > 0
              ? `, with ${state.spotsLeft} ${state.spotsLeft === 1 ? "spot" : "spots"} still open.`
              : "."}
          </p>
        ) : null}

        <p className="t-small text-muted">
          Changed your mind? You can go back to sign-ups until the first score is entered.
        </p>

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

/** The way back: before the first score, the scorekeeper can reopen sign-ups (fixtures are redrawn on start). */
export function ReopenSignUpsSheet({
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
  onConfirm: () => void;
}) {
  const { tournament, teams } = snapshot;
  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      kicker={tournament.name}
      title={tournament.registration ? "Back to sign-ups?" : "Open sign-ups?"}
    >
      <div className="space-y-6">
        <p className="t-medium">
          You get a link to share so more teams can sign up themselves. The {teams.length} teams already in stay in.
        </p>
        <p className="rounded-xs bg-surface px-4 py-3 t-regular">
          The fixtures are cleared for now and drawn again, with everyone, when you start the tournament. No score has
          been entered yet, so nothing is lost.
        </p>
        <div className="flex gap-3">
          <Button size="lg" className="flex-1" onClick={onConfirm} disabled={pending}>
            {pending ? "Opening…" : "Open sign-ups"}
          </Button>
          <Button size="lg" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
