"use client";

import type { TournamentView } from "@/client/hooks/use-tournament-view";
import { Button } from "@/ui/button";
import { Sheet } from "@/ui/sheet";

export function StatusSheet({
  open,
  view,
  onClose,
  onConfirm,
  pending,
}: {
  open: boolean;
  view: TournamentView;
  onClose: () => void;
  onConfirm: () => void;
  pending: boolean;
}) {
  const remaining = view.progress.total - view.progress.played;
  const finishing = !view.isFinished;
  const leader = view.standings[0];

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      kicker={view.tournament.name}
      title={finishing ? "Finish the tournament?" : "Reopen the tournament?"}
    >
      <div className="space-y-6">
        {finishing ? (
          <>
            <p className="t-medium">
              Results will be locked and {leader && view.progress.played > 0 ? `${leader.team.name} crowned champions` : "the final table shown"} on every screen.
            </p>
            {remaining > 0 ? (
              <p className="rounded-xs bg-pink px-4 py-3 t-regular text-black">
                {remaining} {remaining === 1 ? "match hasn't" : "matches haven't"} been played yet. They&apos;ll stay unplayed.
              </p>
            ) : null}
          </>
        ) : (
          <p className="t-medium">Results become editable again. The reopening is recorded in the history.</p>
        )}
        <div className="flex gap-3">
          <Button size="lg" className="flex-1" onClick={onConfirm} disabled={pending}>
            {finishing ? "Finish & lock results" : "Reopen"}
          </Button>
          <Button size="lg" variant="outline" onClick={onClose}>
            Cancel
          </Button>
        </div>
      </div>
    </Sheet>
  );
}
