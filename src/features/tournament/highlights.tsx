"use client";

import type { TournamentView } from "@/client/hooks/use-tournament-view";
import type { Match } from "@/domain";
import { Button } from "@/ui/button";
import { Monogram } from "@/ui/monogram";
import { NumberRoll } from "@/ui/number-roll";
import { RelativeTime } from "@/ui/relative-time";

/** "Next up · Latest result · In the lead" — the three things people glance for. */
export function Highlights({
  view,
  canEdit,
  onEnterResult,
  onSelectMatch,
}: {
  view: TournamentView;
  canEdit: boolean;
  onEnterResult: (match: Match) => void;
  onSelectMatch: (match: Match) => void;
}) {
  const { next, latest, standings, teamsById, progress, clinched, isFinished } = view;
  const leader = progress.played > 0 ? standings[0] : null;

  return (
    <div className="grid-site gap-y-0">
      <Cell kicker={isFinished ? "Status" : "Next up"} index={0}>
        {isFinished ? (
          <p className="t-xl">Finished · results locked</p>
        ) : next ? (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <button type="button" onClick={() => onSelectMatch(next)} className="group flex min-w-0 items-center gap-3 text-left">
              <Monogram team={teamsById.get(next.homeTeamId)!} size="md" />
              <span className="text-muted">vs</span>
              <Monogram team={teamsById.get(next.awayTeamId)!} size="md" />
              <span className="hover-line min-w-0 truncate t-medium">
                {teamsById.get(next.homeTeamId)!.name} vs {teamsById.get(next.awayTeamId)!.name}
              </span>
            </button>
            {canEdit ? (
              <Button size="sm" onClick={() => onEnterResult(next)}>
                Enter result
              </Button>
            ) : null}
          </div>
        ) : (
          <p className="t-xl">All matches played</p>
        )}
      </Cell>

      <Cell kicker="Latest result" index={1}>
        {latest?.result ? (
          <button type="button" onClick={() => onSelectMatch(latest)} className="group flex flex-wrap items-baseline gap-x-3 text-left">
            <span className="hover-line t-medium">
              {teamsById.get(latest.homeTeamId)!.shortName}{" "}
              <span className="tabular">
                {latest.result.homeScore}–{latest.result.awayScore}
              </span>{" "}
              {teamsById.get(latest.awayTeamId)!.shortName}
            </span>
            <RelativeTime iso={latest.result.playedAt} className="t-small text-muted" />
          </button>
        ) : (
          <p className="t-medium text-muted">Nothing yet — go play.</p>
        )}
      </Cell>

      <Cell kicker={isFinished ? "Champions" : clinched ? "Title clinched" : "In the lead"} index={2}>
        {leader ? (
          <div className="flex items-center gap-3">
            <Monogram team={leader.team} size="md" />
            <span className="min-w-0 flex-1 truncate t-medium">{leader.team.name}</span>
            <span className="t-medium tabular">
              <NumberRoll value={leader.points} /> pts
            </span>
          </div>
        ) : (
          <p className="t-medium text-muted">Up for grabs</p>
        )}
      </Cell>
    </div>
  );
}

function Cell({ kicker, children, index }: { kicker: string; children: React.ReactNode; index: number }) {
  return (
    <div className="hairline col-span-12 py-4 md:col-span-4 md:py-5 md:pr-6" style={{ ["--i" as string]: index }}>
      <p className="kicker mb-2 md:mb-3">{kicker}</p>
      {children}
    </div>
  );
}
