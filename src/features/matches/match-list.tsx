"use client";

import { useState } from "react";
import type { TournamentView } from "@/client/hooks/use-tournament-view";
import { involves, playedMatches, upcomingMatches, winnerId, type Match } from "@/domain";
import { buttonClasses } from "@/ui/button";
import { cn } from "@/ui/cn";
import { RelativeTime } from "@/ui/relative-time";
import { TeamLabel } from "../teams/team-label";

type Filter = "all" | "mine" | "upcoming" | "played" | "edited";

export function MatchList({
  view,
  canEdit,
  myTeamId = null,
  onSelect,
  onEnterResult,
}: {
  view: TournamentView;
  /** Scorekeeper mode: played matches also get an inline Edit button. */
  canEdit: boolean;
  /** The viewer's team: enables the "My matches" filter and highlights their fixtures. */
  myTeamId?: string | null;
  onSelect: (match: Match) => void;
  onEnterResult: (match: Match) => void;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const upcomingAll = upcomingMatches(view.matches);
  const playedAll = playedMatches(view.matches);
  const editedAll = playedAll.filter((m) => m.editCount > 0);
  const mineCount = myTeamId ? view.matches.filter((m) => involves(m, myTeamId)).length : 0;

  // Reset invalid filter if e.g. user switches identity or edited count becomes 0.
  const activeFilter: Filter =
    (filter === "mine" && !myTeamId) || (filter === "edited" && editedAll.length === 0) ? "all" : filter;

  const filterMatch = (m: Match) => {
    if (activeFilter === "mine" && myTeamId) return involves(m, myTeamId);
    if (activeFilter === "edited") return m.editCount > 0;
    return true;
  };

  const upcoming = activeFilter === "played" || activeFilter === "edited" ? [] : upcomingAll.filter(filterMatch);
  const played = activeFilter === "upcoming" ? [] : playedAll.filter(filterMatch);

  const showUpcomingSection = !view.isFinished && activeFilter !== "played" && activeFilter !== "edited";
  const showPlayedSection = activeFilter !== "upcoming";

  const filters: Array<{ id: Filter; label: string; count: number }> = [
    { id: "all", label: "All", count: view.matches.length },
    ...(myTeamId ? [{ id: "mine" as const, label: "My matches", count: mineCount }] : []),
    ...(!view.isFinished ? [{ id: "upcoming" as const, label: "To play", count: upcomingAll.length }] : []),
    { id: "played", label: "Played", count: playedAll.length },
    ...(editedAll.length > 0 ? [{ id: "edited" as const, label: "Edited", count: editedAll.length }] : []),
  ];

  return (
    <div className="max-w-4xl space-y-10">
      <div className="flex flex-wrap gap-2" role="group" aria-label="Filter matches">
        {filters.map((item) => {
          const selected = activeFilter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-pressed={selected}
              onClick={() => setFilter(item.id)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full px-3.5 t-small transition-colors",
                selected ? "bg-inverse-bg text-inverse-fg" : "bg-surface text-muted hover:bg-surface-2 hover:text-fg",
              )}
            >
              <span>{item.label}</span>
              <span className="tabular opacity-65">{item.count}</span>
            </button>
          );
        })}
      </div>

      {showUpcomingSection ? (
        <section aria-labelledby="upcoming-heading">
          <h3 id="upcoming-heading" className="kicker mb-4">
            Up next · {upcoming.length} to play
          </h3>
          {upcoming.length === 0 ? (
            <p className="hairline hairline-soft py-6 text-muted">
              {activeFilter === "mine" ? "All your matches have been played." : "Every match has been played."}
            </p>
          ) : (
            <ul>
              {upcoming.map((match, i) => (
                <MatchRow
                  key={match.id}
                  index={i}
                  match={match}
                  view={view}
                  isNext={match.id === view.next?.id}
                  isMine={Boolean(myTeamId && involves(match, myTeamId))}
                  canEditPlayed={canEdit}
                  onSelect={onSelect}
                  onEnterResult={onEnterResult}
                />
              ))}
            </ul>
          )}
        </section>
      ) : null}

      {showPlayedSection ? (
        <section aria-labelledby="played-heading">
          <h3 id="played-heading" className="kicker mb-4">
            {activeFilter === "edited" ? `Edited · ${played.length}` : `Played · ${played.length}`}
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
                  isMine={Boolean(myTeamId && involves(match, myTeamId))}
                  canEditPlayed={canEdit}
                  onSelect={onSelect}
                  onEnterResult={onEnterResult}
                />
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}

function MatchRow({
  match,
  view,
  isNext,
  isMine,
  canEditPlayed,
  onSelect,
  onEnterResult,
  index,
}: {
  match: Match;
  view: TournamentView;
  isNext: boolean;
  isMine: boolean;
  canEditPlayed: boolean;
  onSelect: (match: Match) => void;
  onEnterResult: (match: Match) => void;
  index: number;
}) {
  const home = view.teamsById.get(match.homeTeamId)!;
  const away = view.teamsById.get(match.awayTeamId)!;
  const winner = winnerId(match);
  const canScoreNow = !match.result && !view.isFinished;

  return (
    <li
      className={cn("hairline hairline-soft", isMine && "-mx-2 rounded-xs bg-surface/65 px-2")}
      style={{ ["--i" as string]: Math.min(index, 8) }}
    >
      <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 py-3.5 md:grid-cols-[3rem_minmax(0,1fr)_5.5rem_minmax(0,1fr)_8.5rem] md:gap-4">
        <span className="hidden t-small text-muted tabular md:block">
          {isNext ? (
            <span className="inline-flex items-center gap-1.5 text-fg">
              <span className="size-1.5 rounded-full bg-dot-green" />
              Next
            </span>
          ) : (
            `#${match.order}`
          )}
        </span>

        {/* Right-aligned home team meets center score for effortless scanning */}
        <TeamLabel
          team={home}
          size="sm"
          reverse
          dim={Boolean(winner && winner !== home.id)}
          showMembers={false}
        />

        <button
          type="button"
          onClick={() => (canScoreNow ? onEnterResult(match) : onSelect(match))}
          className="group flex flex-col items-center justify-center rounded-xs px-2 py-1 transition-colors hover:bg-surface-2"
          aria-label={
            match.result
              ? `${home.name} ${match.result.homeScore}, ${away.name} ${match.result.awayScore} — details`
              : `${home.name} vs ${away.name} — enter score`
          }
        >
          {match.result ? (
            <span className="t-large tabular">
              {match.result.homeScore}–{match.result.awayScore}
            </span>
          ) : (
            <span className="t-regular text-muted">vs</span>
          )}
          {match.editCount > 0 ? (
            <span className="inline-flex items-center gap-1 t-small text-muted">
              <span className="size-1.5 rounded-full bg-dot-yellow" />
              Edited
            </span>
          ) : null}
        </button>

        <TeamLabel
          team={away}
          size="sm"
          dim={Boolean(winner && winner !== away.id)}
          showMembers={false}
        />

        <div className="col-span-3 flex items-center justify-between gap-3 md:col-span-1 md:justify-end">
          {match.result ? (
            <RelativeTime iso={match.result.playedAt} className="t-small text-muted" />
          ) : (
            <span className="t-small text-muted md:hidden">
              {isNext ? "Next on table" : `Match #${match.order}`}
            </span>
          )}
          {canScoreNow ? (
            <button
              type="button"
              onClick={() => onEnterResult(match)}
              className={buttonClasses({
                size: "sm",
                variant: isNext ? "primary" : "outline",
              })}
            >
              Enter score
            </button>
          ) : match.result && canEditPlayed && !view.isFinished ? (
            <button
              type="button"
              onClick={() => onEnterResult(match)}
              className={buttonClasses({
                size: "sm",
                variant: "ghost",
                className: "text-muted",
              })}
            >
              Edit
            </button>
          ) : null}
        </div>
      </div>
    </li>
  );
}
