"use client";

import { useHistory } from "@/client/hooks/use-admin";
import type { TournamentView } from "@/client/hooks/use-tournament-view";
import type { AuditEvent, Match } from "@/domain";
import { Button } from "@/ui/button";
import { RelativeTime } from "@/ui/relative-time";
import { describeEvent, signature } from "../history/describe-event";

const EDITS = new Set<AuditEvent["type"]>(["corrected", "cleared"]);

/**
 * The scorekeeper doesn't type in every score any more — players do. Their
 * job is oversight: see every edit as it happens and undo any of them in one
 * tap. Everything else (finish, reopen) is in the header; the next match is
 * one tap away under "Next on the table".
 */
export function ScorekeeperPanel({
  view,
  canEdit,
  onRevert,
}: {
  view: TournamentView;
  canEdit: boolean;
  /** Put the match back to the score it had before `event`. */
  onRevert: (event: AuditEvent, match: Match) => void;
}) {
  const { data, isPending } = useHistory(view.tournament.slug);
  const history = data ?? [];
  const edits = history.filter((e) => EDITS.has(e.type)).slice(0, 6);
  // History is newest first, so the first event per match is its latest change.
  const latestByMatch = new Map<string, string>();
  for (const event of history) {
    if (event.matchId && !latestByMatch.has(event.matchId)) latestByMatch.set(event.matchId, event.id);
  }

  return (
    <section aria-label="Scorekeeper">
      <p className="kicker mb-3">Scorekeeper</p>
      <h2 className="t-xl">
        {isPending
          ? "Recent edits"
          : edits.length
            ? "Recent edits — revert anything that looks wrong"
            : "No edits yet. Every score is as it was first entered."}
      </h2>

      {edits.length > 0 ? (
        <ul className="mt-6">
          {edits.map((event) => {
            const match = view.matches.find((m) => m.id === event.matchId);
            const { title, detail } = describeEvent(event, view);
            // Only the latest change to a match can be reverted cleanly.
            const isLatest = match ? latestByMatch.get(match.id) === event.id : false;
            return (
              <li
                key={event.id}
                className="hairline hairline-soft flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-4"
              >
                <div className="flex min-w-0 flex-1 basis-56 gap-3">
                  <span aria-hidden="true" className="mt-[0.55rem] size-2 shrink-0 rounded-full bg-dot-yellow" />
                  <div className="min-w-0">
                    <p className="t-regular md:t-medium">{title}</p>
                    <p className="t-small text-muted">
                      {[detail, event.reason ? `“${event.reason}”` : null].filter(Boolean).join(" · ")}
                    </p>
                    <p className="t-small text-muted">
                      <RelativeTime iso={event.at} /> · {signature(event, view)}
                    </p>
                  </div>
                </div>
                {canEdit && match && event.before ? (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={!isLatest}
                    title={isLatest ? undefined : "This match has changed again since"}
                    onClick={() => onRevert(event, match)}
                  >
                    Revert
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </section>
  );
}
