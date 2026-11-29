"use client";

import type { TournamentView } from "@/client/hooks/use-tournament-view";
import { involves, membersLabel, upcomingMatches, type Match } from "@/domain";
import { cn } from "@/ui/cn";
import { ArrowRight } from "@/ui/icons";
import { Monogram } from "@/ui/monogram";
import { Sheet } from "@/ui/sheet";

/**
 * Pick any unplayed match to report a score for — used when scanning the TV
 * QR code (`?report=1`) or logging an out-of-order / watched match.
 */
export function QuickReportSheet({
  open,
  view,
  myTeamId,
  onClose,
  onSelectMatch,
}: {
  open: boolean;
  view: TournamentView;
  myTeamId: string | null;
  onClose: () => void;
  onSelectMatch: (match: Match) => void;
}) {
  const upcoming = upcomingMatches(view.matches);
  const mine = myTeamId ? upcoming.filter((m) => involves(m, myTeamId)) : [];
  const mineIds = new Set(mine.map((m) => m.id));
  const others = upcoming.filter((m) => !mineIds.has(m.id));

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && onClose()}
      kicker={view.tournament.name}
      title="Which match did you play?"
    >
      {upcoming.length === 0 ? (
        <p className="t-medium text-muted">Every match has been played. Tap any result on the grid to inspect or edit it.</p>
      ) : (
        <div className="space-y-8">
          {mine.length > 0 ? (
            <section>
              <p className="kicker mb-2">Your matches</p>
              <ul>
                {mine.map((match) => (
                  <FixtureRow
                    key={match.id}
                    match={match}
                    view={view}
                    isNext={match.id === view.next?.id}
                    onSelect={() => {
                      onClose();
                      onSelectMatch(match);
                    }}
                  />
                ))}
              </ul>
            </section>
          ) : null}

          {others.length > 0 ? (
            <section>
              <p className="kicker mb-2">{mine.length > 0 ? "Other upcoming matches" : "Upcoming matches"}</p>
              <ul>
                {others.map((match) => (
                  <FixtureRow
                    key={match.id}
                    match={match}
                    view={view}
                    isNext={match.id === view.next?.id}
                    onSelect={() => {
                      onClose();
                      onSelectMatch(match);
                    }}
                  />
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      )}
    </Sheet>
  );
}

function FixtureRow({
  match,
  view,
  isNext,
  onSelect,
}: {
  match: Match;
  view: TournamentView;
  isNext: boolean;
  onSelect: () => void;
}) {
  const home = view.teamsById.get(match.homeTeamId)!;
  const away = view.teamsById.get(match.awayTeamId)!;

  return (
    <li className="hairline hairline-soft">
      <button
        type="button"
        onClick={onSelect}
        className="group flex w-full items-center justify-between gap-3 py-3.5 text-left transition-colors"
      >
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5">
              <Monogram team={home} size="xs" />
              <span className="t-medium">{home.name}</span>
            </span>
            <span className="t-small text-muted">vs</span>
            <span className="inline-flex items-center gap-1.5">
              <Monogram team={away} size="xs" />
              <span className="t-medium">{away.name}</span>
            </span>
          </div>
          <p className="mt-1 truncate t-small text-muted">
            {isNext ? (
              <span className="mr-2 inline-flex items-center gap-1.5 text-fg">
                <span className="size-1.5 rounded-full bg-dot-green" />
                Next on table
              </span>
            ) : (
              <span className="mr-2 tabular">#{match.order}</span>
            )}
            <span>
              {membersLabel(home)} · {membersLabel(away)}
            </span>
          </p>
        </div>
        <span
          className={cn(
            "inline-flex size-8 shrink-0 items-center justify-center rounded-full transition-colors",
            isNext
              ? "bg-inverse-bg text-inverse-fg"
              : "bg-surface text-muted group-hover:bg-inverse-bg group-hover:text-inverse-fg",
          )}
        >
          <ArrowRight size={15} />
        </span>
      </button>
    </li>
  );
}
