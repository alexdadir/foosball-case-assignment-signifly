"use client";

import type { TournamentView } from "@/client/hooks/use-tournament-view";
import { upcomingMatches, type Match } from "@/domain";
import { cn } from "@/ui/cn";
import { Monogram } from "@/ui/monogram";
import { NumberRoll } from "@/ui/number-roll";
import { RelativeTime } from "@/ui/relative-time";

/** What's happening at the table right now: next up, the latest result, the leader. */
export function OnTheTable({ view, onSelectMatch }: { view: TournamentView; onSelectMatch: (match: Match) => void }) {
  const { latest, standings, teamsById, clinched, isFinished, matches, progress } = view;
  const leader = progress.played > 0 ? standings[0] : null;
  const queue = isFinished ? [] : upcomingMatches(matches).slice(0, 3);
  const [next, ...then] = queue;

  return (
    <section aria-label="On the table" className="space-y-0">
      <Block kicker={isFinished ? "Status" : "Next on the table"}>
        {isFinished ? (
          <p className="t-large">Finished · results locked</p>
        ) : next ? (
          <>
            <Fixture match={next} view={view} onSelect={onSelectMatch} />
            {then.length > 0 ? (
              <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 t-small text-muted">
                Then
                {then.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onSelectMatch(m)}
                    className="hover-line inline-flex items-center gap-1"
                  >
                    {teamsById.get(m.homeTeamId)!.shortName} v {teamsById.get(m.awayTeamId)!.shortName}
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
          <div className="flex items-center gap-3">
            <Monogram team={leader.team} size="sm" />
            <span className="min-w-0 flex-1 truncate t-large">{leader.team.name}</span>
            <span className="t-large tabular">
              <NumberRoll value={leader.points} /> pts
            </span>
          </div>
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
}: {
  match: Match;
  view: TournamentView;
  onSelect: (match: Match) => void;
}) {
  const home = view.teamsById.get(match.homeTeamId)!;
  const away = view.teamsById.get(match.awayTeamId)!;
  return (
    <button type="button" onClick={() => onSelect(match)} className="group flex w-full min-w-0 items-center gap-2 text-left">
      <Monogram team={home} size="sm" />
      <span className="text-muted">v</span>
      <Monogram team={away} size="sm" />
      <span className="hover-line ml-1 min-w-0 truncate t-large">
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
