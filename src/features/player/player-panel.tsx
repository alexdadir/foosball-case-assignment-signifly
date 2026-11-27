"use client";

import type { PlayerSession } from "@/client/hooks/use-player";
import type { TournamentView } from "@/client/hooks/use-tournament-view";
import { hasDefaultName, opponentOf, teamQueue, type Match } from "@/domain";
import { Button } from "@/ui/button";
import { Monogram } from "@/ui/monogram";

/**
 * The player's corner of the page, built around the three things they come
 * for: enter a score after a match, see their next match, see where they
 * stand.
 */
export function PlayerPanel({
  view,
  player,
  onPick,
  onRename,
  onEnterScore,
  onOpenMatch,
}: {
  view: TournamentView;
  player: PlayerSession;
  /** Open the "Who are you?" picker. */
  onPick: () => void;
  /** Open the optional team-name sheet. */
  onRename: () => void;
  onEnterScore: (match: Match) => void;
  onOpenMatch: (match: Match) => void;
}) {
  const { me } = player;

  if (!me) {
    if (player.watching) {
      return (
        <p className="t-regular text-muted">
          Just watching ·{" "}
          <button type="button" onClick={onPick} className="hover-line text-fg">
            Playing? Pick your name
          </button>
        </p>
      );
    }
    return (
      <section aria-labelledby="pick-heading">
        <p className="kicker mb-3">Playing in {view.tournament.name}?</p>
        <h2 id="pick-heading" className="t-xl max-w-[28ch]">
          Pick your name to see your next match and enter scores in two taps.
        </h2>
        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Button size="lg" onClick={onPick}>
            Pick your name
          </Button>
          <Button size="lg" variant="ghost" onClick={player.watch}>
            Just watching
          </Button>
        </div>
      </section>
    );
  }

  const team = me.team;
  const row = view.standings.find((r) => r.team.id === team.id);
  const anyPlayed = view.progress.played > 0;
  const queue = view.isFinished ? [] : teamQueue(view.matches, team.id);
  const [next, ...later] = queue;
  const opponent = next ? view.teamsById.get(opponentOf(next.match, team.id))! : null;

  return (
    <section aria-label="You">
      <p className="kicker mb-3">
        Playing as {me.name} ·{" "}
        <button type="button" onClick={onPick} className="hover-line">
          Not you?
        </button>
      </p>
      <div className="flex items-center gap-4">
        <Monogram team={team} size="lg" />
        <div className="min-w-0">
          <p className="flex min-w-0 items-baseline gap-3">
            <span className="truncate t-xl">{team.name}</span>
            <button type="button" onClick={onRename} className="hover-line shrink-0 t-small text-muted">
              {hasDefaultName(team) ? "Name your team" : "Rename"}
            </button>
          </p>
          <p className="t-regular text-muted">
            {row && anyPlayed ? (
              <>
                {ordinal(row.rank)}
                {row.sharedRank ? " (shared)" : ""} · {row.points} pts · {row.won}W {row.lost}L
              </>
            ) : (
              "No results yet"
            )}
          </p>
        </div>
      </div>

      <div className="hairline mt-8 pt-5">
        {view.isFinished ? (
          <p className="t-medium text-muted">The tournament is over — results are locked.</p>
        ) : next && opponent ? (
          <>
            <p className="kicker mb-3">
              Your next match ·{" "}
              <span className="text-fg">
                {next.ahead === 0
                  ? "you're up next"
                  : `${next.ahead} ${next.ahead === 1 ? "match" : "matches"} before yours`}
              </span>
            </p>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <button
                type="button"
                onClick={() => onOpenMatch(next.match)}
                className="group flex min-w-0 items-center gap-3 text-left"
              >
                <span className="t-medium text-muted">vs</span>
                <Monogram team={opponent} size="md" />
                <span className="min-w-0">
                  <span className="hover-line block truncate t-large">{opponent.name}</span>
                  <span className="block truncate t-small text-muted">{opponent.members.join(" & ")}</span>
                </span>
              </button>
              <Button size="lg" onClick={() => onEnterScore(next.match)} className="max-sm:w-full">
                Enter score
              </Button>
            </div>
            {later.length > 0 ? (
              <div className="mt-5 flex flex-wrap items-center gap-2 t-small text-muted">
                <span>Played another one first?</span>
                {later.map(({ match }) => {
                  const other = view.teamsById.get(opponentOf(match, team.id))!;
                  return (
                    <button
                      key={match.id}
                      type="button"
                      onClick={() => onEnterScore(match)}
                      aria-label={`Enter score against ${other.name}`}
                      title={`Enter score against ${other.name}`}
                      className="rounded-xs transition-transform hover:-translate-y-0.5"
                    >
                      <Monogram team={other} size="sm" />
                    </button>
                  );
                })}
              </div>
            ) : null}
          </>
        ) : (
          <p className="t-medium">All your matches are played. Nice work.</p>
        )}
      </div>
    </section>
  );
}

function ordinal(n: number) {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
}
