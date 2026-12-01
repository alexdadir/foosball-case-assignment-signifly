"use client";

import type { TournamentView } from "@/client/hooks/use-tournament-view";
import { membersLabel, winnerId, type Match } from "@/domain";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Monogram } from "@/ui/monogram";
import { formatDateTime } from "@/ui/relative-time";
import { Sheet } from "@/ui/sheet";
import { ActivityLog } from "../history/activity-log";

/** One match: the score, who played, and every change ever made to it. */
export function MatchDetailSheet({
  match,
  view,
  slug,
  onClose,
  onEdit,
}: {
  match: Match | null;
  view: TournamentView;
  slug: string;
  onClose: () => void;
  /** Enter or change the score. */
  onEdit: (match: Match) => void;
}) {
  // Always show the freshest version of the match (it may change while open).
  const current = match ? (view.matches.find((m) => m.id === match.id) ?? null) : null;
  const home = current ? view.teamsById.get(current.homeTeamId) : undefined;
  const away = current ? view.teamsById.get(current.awayTeamId) : undefined;
  const winner = current ? winnerId(current) : null;

  return (
    <Sheet
      open={Boolean(current && home && away)}
      onOpenChange={(open) => !open && onClose()}
      kicker={current ? `Match #${current.order}${view.tournament.format.legs === 2 ? ` · Leg ${current.leg}` : ""}` : ""}
      title={home && away ? `${home.name} vs ${away.name}` : ""}
    >
      {current && home && away ? (
        <div className="space-y-10">
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-4 pt-2">
            {[home, away].map((team, i) => (
              <div key={team.id} className={cn("flex flex-col items-center gap-3 text-center", i === 1 && "order-3")}>
                <Monogram team={team} size="lg" />
                <div>
                  <p className={cn("t-medium", winner && winner !== team.id && "text-muted")}>{team.name}</p>
                  <p className="t-small text-muted">{membersLabel(team)}</p>
                </div>
              </div>
            ))}
            <div className="order-2 text-center">
              {current.result ? (
                <p className="t-h3 tabular">
                  {current.result.homeScore}–{current.result.awayScore}
                </p>
              ) : (
                <p className="t-xl text-muted">vs</p>
              )}
            </div>
          </div>

          <p className="text-center t-small text-muted">
            {current.result ? (
              <>
                Played {formatDateTime(current.result.playedAt)}
                {current.editCount ? (
                  <>
                    {" · "}
                    <span className="text-fg">Edited</span> {current.editCount === 1 ? "once" : `${current.editCount}×`},
                    see the history below
                  </>
                ) : null}
              </>
            ) : current.id === view.next?.id ? (
              "Next up on the table"
            ) : (
              "Not played yet"
            )}
          </p>

          {!view.isFinished ? (
            <Button
              className="w-full"
              size="lg"
              variant={current.result ? "outline" : "primary"}
              onClick={() => onEdit(current)}
            >
              {current.result ? "Change the score" : "Enter the score"}
            </Button>
          ) : null}

          <section>
            <h3 className="kicker mb-3">History</h3>
            <ActivityLog slug={slug} snapshot={view} matchId={current.id} />
          </section>
        </div>
      ) : null}
    </Sheet>
  );
}
