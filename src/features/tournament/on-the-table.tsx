"use client";

import type { TournamentView } from "@/client/hooks/use-tournament-view";
import { upcomingMatches, type Match, type Team } from "@/domain";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Monogram } from "@/ui/monogram";
import { NumberRoll } from "@/ui/number-roll";
import { RelativeTime } from "@/ui/relative-time";

/**
 * Live pulse of the table: what's playing or queued next, the latest result,
 * and who's leading. Avoids duplicating "Next on the table" when the main
 * left panel is already highlighting it for an unpicked player.
 */
export function OnTheTable({
  view,
  featuredMatchId = null,
  onSelectMatch,
  onEnterScore,
  onSelectTeam,
}: {
  view: TournamentView;
  /** Match already promoted in the primary action panel, so we don't repeat it verbatim. */
  featuredMatchId?: string | null;
  onSelectMatch: (match: Match) => void;
  onEnterScore: (match: Match) => void;
  onSelectTeam?: (team: Team) => void;
}) {
  const { latest, standings, teamsById, clinched, isFinished, matches, progress } = view;
  const leader = progress.played > 0 ? standings[0] : null;
  const queue = isFinished ? [] : upcomingMatches(matches).slice(0, 4);
  const [next, ...then] = queue;
  const nextAlreadyFeatured = Boolean(next && featuredMatchId && next.id === featuredMatchId);

  return (
    <section aria-label="On the table" className="space-y-0">
      <Block
        kicker={
          isFinished
            ? "Status"
            : nextAlreadyFeatured
              ? "Up after this"
              : "Next on the table"
        }
        className={cn(nextAlreadyFeatured && then.length === 0 && "max-lg:hidden")}
      >
        {isFinished ? (
          <p className="t-large">Finished · results locked</p>
        ) : nextAlreadyFeatured ? (
          then.length > 0 ? (
            <ul className="space-y-2.5">
              {then.slice(0, 2).map((m) => (
                <li key={m.id}>
                  <Fixture match={m} view={view} onSelect={onEnterScore} compact />
                </li>
              ))}
            </ul>
          ) : (
            <p className="t-regular text-muted">This is the final match of the tournament.</p>
          )
        ) : next ? (
          <>
            <div className="flex items-center justify-between gap-3">
              <Fixture match={next} view={view} onSelect={onEnterScore} />
              <Button size="sm" variant="outline" onClick={() => onEnterScore(next)} className="shrink-0">
                Score
              </Button>
            </div>
            {then.length > 0 ? (
              <p className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 t-small text-muted">
                <span>Then</span>
                {then.slice(0, 2).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onEnterScore(m)}
                    className="hover-line inline-flex items-center gap-1"
                  >
                    {teamsById.get(m.homeTeamId)!.name} v {teamsById.get(m.awayTeamId)!.name}
                  </button>
                ))}
              </p>
            ) : null}
          </>
        ) : (
          <p className="t-large">All matches played</p>
        )}
      </Block>

      {/* On phones the standings and match list right below already cover these two. */}
      <Block kicker="Latest result" className="max-lg:hidden">
        {latest?.result ? (
          <button
            type="button"
            onClick={() => onSelectMatch(latest)}
            className="group flex flex-wrap items-center gap-x-3 gap-y-1 text-left"
          >
            <span className="flex items-center gap-2 t-large">
              <Monogram team={teamsById.get(latest.homeTeamId)!} size="sm" />
              <span className="hover-line tabular">
                {latest.result.homeScore}–{latest.result.awayScore}
              </span>
              <Monogram team={teamsById.get(latest.awayTeamId)!} size="sm" />
            </span>
            <span className="t-small text-muted">
              {latest.editCount > 0 ? "Edited · " : ""}
              <RelativeTime iso={latest.result.playedAt} />
            </span>
          </button>
        ) : (
          <p className="t-large text-muted">Nothing yet — go play.</p>
        )}
      </Block>

      <Block kicker={isFinished ? "Champions" : clinched ? "Title clinched" : "In the lead"} className="max-lg:hidden">
        {leader ? (
          <button
            type="button"
            onClick={() => onSelectTeam?.(leader.team)}
            className="group flex w-full items-center gap-3 text-left"
          >
            <Monogram team={leader.team} size="sm" />
            <span className="hover-line min-w-0 flex-1 truncate t-large">{leader.team.name}</span>
            <span className="t-large tabular">
              <NumberRoll value={leader.points} /> pts
            </span>
          </button>
        ) : (
          <p className="t-large text-muted">Up for grabs</p>
        )}
      </Block>
    </section>
  );
}

function Fixture({
  match,
  view,
  onSelect,
  compact = false,
}: {
  match: Match;
  view: TournamentView;
  onSelect: (match: Match) => void;
  compact?: boolean;
}) {
  const home = view.teamsById.get(match.homeTeamId)!;
  const away = view.teamsById.get(match.awayTeamId)!;
  return (
    <button type="button" onClick={() => onSelect(match)} className="group flex min-w-0 flex-1 items-center gap-2 text-left">
      <Monogram team={home} size={compact ? "xs" : "sm"} />
      <span className="text-muted t-small">v</span>
      <Monogram team={away} size={compact ? "xs" : "sm"} />
      <span className={cn("hover-line ml-1 min-w-0 truncate", compact ? "t-regular" : "t-medium")}>
        {home.name} v {away.name}
      </span>
    </button>
  );
}

function Block({ kicker, className, children }: { kicker: string; className?: string; children: React.ReactNode }) {
  return (
    <div className={cn("hairline py-4 md:py-5", className)}>
      <p className="kicker mb-2">{kicker}</p>
      {children}
    </div>
  );
}
