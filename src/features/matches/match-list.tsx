"use client";

import type { TournamentView } from "@/client/hooks/use-tournament-view";
import { involves, playedMatches, upcomingMatches, winnerId, type Match } from "@/domain";
import { buttonClasses } from "@/ui/button";
import { cn } from "@/ui/cn";
import { RelativeTime } from "@/ui/relative-time";
import { TeamLabel } from "../teams/team-label";

export function MatchList({
  view,
  canEdit,
  myTeamId = null,
  onSelect,
  onEnterResult,
}: {
  view: TournamentView;
  /** Scorekeeper mode: every match gets an enter / edit button. */
  canEdit: boolean;
  /** The viewer's team: their own upcoming matches get an "Enter score" button. */
  myTeamId?: string | null;
  onSelect: (match: Match) => void;
  onEnterResult: (match: Match) => void;
}) {
  const upcoming = upcomingMatches(view.matches);
  const played = playedMatches(view.matches);

  return (
    <div className="space-y-14">
      {!view.isFinished ? (
        <section aria-labelledby="upcoming-heading">
          <h3 id="upcoming-heading" className="kicker mb-4">
            Up next · {upcoming.length} to play
          </h3>
          {upcoming.length === 0 ? (
            <p className="hairline hairline-soft py-6 text-muted">Every match has been played.</p>
          ) : (
            <ul>
              {upcoming.map((match, i) => (
                <MatchRow
                  key={match.id}
                  index={i}
                  match={match}
                  view={view}
                  isNext={match.id === view.next?.id}
                  canEdit={canEdit || Boolean(myTeamId && involves(match, myTeamId))}
                  onSelect={onSelect}
                  onEnterResult={onEnterResult}
                />
              ))}
            </ul>
          )}
        </section>
      ) : null}
      <section aria-labelledby="played-heading">
        <h3 id="played-heading" className="kicker mb-4">
          Played · {played.length}
        </h3>
        {played.length === 0 ? (
          <p className="hairline hairline-soft py-6 text-muted">No results yet.</p>
        ) : (
          <ul>
            {played.map((match, i) => (
              <MatchRow
                key={match.id}
                index={i}
                match={match}
                view={view}
                isNext={false}
                canEdit={canEdit}
                onSelect={onSelect}
                onEnterResult={onEnterResult}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function MatchRow({
  match,
  view,
  isNext,
  canEdit,
  onSelect,
  onEnterResult,
  index,
}: {
  match: Match;
  view: TournamentView;
  isNext: boolean;
  canEdit: boolean;
  onSelect: (match: Match) => void;
  onEnterResult: (match: Match) => void;
  index: number;
}) {
  const home = view.teamsById.get(match.homeTeamId)!;
  const away = view.teamsById.get(match.awayTeamId)!;
  const winner = winnerId(match);

  return (
    <li className="hairline hairline-soft" style={{ ["--i" as string]: Math.min(index, 8) }}>
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 py-4 md:grid-cols-[2.5rem_minmax(0,1fr)_5.5rem_minmax(0,1fr)_9rem] md:gap-4">
        <span className="hidden t-small text-muted tabular md:block">
          {isNext ? <span className="text-fg">Next</span> : `#${match.order}`}
        </span>
        <TeamLabel team={home} size="sm" dim={Boolean(winner && winner !== home.id)} showMembers={false} />
        <button
          type="button"
          onClick={() => onSelect(match)}
          className="group flex flex-col items-center justify-center rounded-xs px-2 py-1 transition-colors hover:bg-surface"
          aria-label={
            match.result
              ? `${home.name} ${match.result.homeScore}, ${away.name} ${match.result.awayScore} — details`
              : `${home.name} vs ${away.name} — details`
          }
        >
          {match.result ? (
            <span className="t-large tabular">
              {match.result.homeScore}–{match.result.awayScore}
            </span>
          ) : (
            <span className="t-regular text-muted">vs</span>
          )}
          {match.editCount > 0 ? <span className="t-small text-muted">Edited</span> : null}
        </button>
        <TeamLabel
          team={away}
          size="sm"
          reverse
          dim={Boolean(winner && winner !== away.id)}
          showMembers={false}
        />
        <div className="col-span-3 flex items-center justify-between gap-3 md:col-span-1 md:justify-end">
          {match.result ? (
            <RelativeTime iso={match.result.playedAt} className="t-small text-muted" />
          ) : (
            <span className="t-small text-muted md:hidden">{isNext ? "Next up" : `Match #${match.order}`}</span>
          )}
          {canEdit && !view.isFinished ? (
            <button
              type="button"
              onClick={() => onEnterResult(match)}
              className={buttonClasses({
                size: "sm",
                variant: match.result ? "ghost" : isNext ? "primary" : "outline",
                className: cn(match.result && "text-muted"),
              })}
            >
              {match.result ? "Edit" : "Enter score"}
            </button>
          ) : null}
        </div>
      </div>
    </li>
  );
}
