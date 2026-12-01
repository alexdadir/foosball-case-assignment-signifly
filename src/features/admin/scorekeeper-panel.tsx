"use client";

import { useHistory } from "@/client/hooks/use-admin";
import type { TournamentView } from "@/client/hooks/use-tournament-view";
import type { AuditEvent, Match } from "@/domain";
import { Button, ButtonLink } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Screen, Share, Trash } from "@/ui/icons";
import { RelativeTime } from "@/ui/relative-time";
import { describeEvent, signature } from "../history/describe-event";

const EDITS = new Set<AuditEvent["type"]>(["corrected", "cleared"]);
const RESULT_EVENTS = new Set<AuditEvent["type"]>(["recorded", "corrected", "cleared"]);

/**
 * The scorekeeper's oversight console:
 * - Fresh tournament (0 played): quick launchpad to share links, open TV mode,
 *   and kick off the first match.
 * - All matches played but still active (only after a reopen — the last score
 *   finishes the tournament by itself): prompt to lock the results again.
 * - Live oversight: feed of recent score edits with one-tap revert.
 */
export function ScorekeeperPanel({
  view,
  canEdit,
  onRevert,
  onShare,
  onFinish,
  onEnterScore,
  onOpenSignUps,
  onDelete,
}: {
  view: TournamentView;
  canEdit: boolean;
  /** Put the match back to the score it had before `event`. */
  onRevert: (event: AuditEvent, match: Match) => void;
  onShare: () => void;
  onFinish: () => void;
  onEnterScore: (match: Match) => void;
  /** Back to sign-ups — only offered before the first score. */
  onOpenSignUps: () => void;
  /** Open the delete-tournament confirmation sheet. */
  onDelete: () => void;
}) {
  const { data, isPending } = useHistory(view.tournament.slug);
  const history = data ?? [];
  const edits = history.filter((e) => EDITS.has(e.type)).slice(0, 6);
  // History is newest first, so the first event per match is its latest change.
  const latestByMatch = new Map<string, string>();
  for (const event of history) {
    // Only score changes count: the automatic finish is also tied to the last match.
    if (event.matchId && RESULT_EVENTS.has(event.type) && !latestByMatch.has(event.matchId)) {
      latestByMatch.set(event.matchId, event.id);
    }
  }

  const isBrandNew = view.progress.played === 0 && !view.isFinished;
  const allDone = view.progress.total > 0 && view.progress.played === view.progress.total && !view.isFinished;

  return (
    <section aria-label="Scorekeeper" className="space-y-6">
      {isBrandNew ? (
        <div>
          <p className="kicker mb-3">Ready to play</p>
          <h2 className="t-xl max-w-[32ch]">
            Share the link with players or put it on the TV — anyone can enter scores without the PIN.
          </h2>
          <div className="mt-5 flex flex-wrap items-center gap-2.5">
            <Button size="md" onClick={onShare}>
              <Share /> Share &amp; QR code
            </Button>
            <ButtonLink href={`/t/${view.tournament.slug}/screen`} size="md" variant="outline">
              <Screen /> Open screen mode
            </ButtonLink>
            {view.next ? (
              <Button size="md" variant="ghost" onClick={() => onEnterScore(view.next!)}>
                Enter first score
              </Button>
            ) : null}
          </div>
          {canEdit ? (
            <p className="mt-5 t-small text-muted">
              {view.tournament.registration ? "Someone missed sign-ups?" : "Rather let more teams sign up?"}{" "}
              <button type="button" onClick={onOpenSignUps} className="hover-line text-fg">
                {view.tournament.registration ? "Reopen sign-ups" : "Open sign-ups"}
              </button>{" "}
              — possible until the first score is in.
            </p>
          ) : null}
        </div>
      ) : null}

      {allDone ? (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xs bg-surface px-5 py-4">
          <div>
            <p className="kicker">All {view.progress.total} matches played</p>
            <p className="mt-0.5 t-large">Done checking? Lock the results and crown the champions again.</p>
          </div>
          <Button size="md" onClick={onFinish}>
            Finish tournament
          </Button>
        </div>
      ) : null}

      {!isBrandNew || edits.length > 0 ? (
        <div>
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
                const isRevert = event.reason === "Reverted by the scorekeeper";
                // Only the latest change to a match can be reverted cleanly.
                const isLatest = match ? latestByMatch.get(match.id) === event.id : false;
                return (
                  <li
                    key={event.id}
                    className="hairline hairline-soft flex flex-wrap items-center justify-between gap-x-4 gap-y-3 py-4"
                  >
                    <div className="flex min-w-0 flex-1 basis-56 gap-3">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "mt-[0.55rem] size-2 shrink-0 rounded-full",
                          isRevert ? "bg-fg/35" : "bg-dot-yellow",
                        )}
                      />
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
        </div>
      ) : null}

      <div className="hairline hairline-soft flex flex-wrap items-center justify-between gap-3 pt-4">
        <p className="t-small text-muted">
          Need to cancel or clean up? Permanently delete this tournament and its matches.
        </p>
        <Button size="sm" variant="ghost" className="shrink-0 text-muted hover:text-red" onClick={onDelete}>
          <Trash /> Delete tournament
        </Button>
      </div>
    </section>
  );
}
