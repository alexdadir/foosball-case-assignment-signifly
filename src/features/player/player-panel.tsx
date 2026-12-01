"use client";

import type { PlayerSession } from "@/client/hooks/use-player";
import type { TournamentView } from "@/client/hooks/use-tournament-view";
import { hasDefaultName, membersLabel, opponentOf, teamQueue, type Match } from "@/domain";
import { Button } from "@/ui/button";
import { Monogram } from "@/ui/monogram";

/**
 * The primary action hub at the top of the dashboard.
 *
 * Core actions stay in front whether or not you've picked your name:
 * - Picked a player: your standing, your next match with one-tap "Enter score",
 *   and readable pills for your other remaining matches.
 * - First visit / watching: immediate "Enter score" for the match on the table
 *   (plus "Report another match") alongside a one-tap "Pick your name".
 */
export function PlayerPanel({
  view,
  player,
  onPick,
  onRename,
  onEnterScore,
  onOpenReport,
  onOpenMatch,
}: {
  view: TournamentView;
  player: PlayerSession;
  /** Open the "Who are you?" picker. */
  onPick: () => void;
  /** Open the optional team-name sheet. */
  onRename: () => void;
  onEnterScore: (match: Match) => void;
  /** Open the quick picker to report any unplayed match. */
  onOpenReport: () => void;
  onOpenMatch: (match: Match) => void;
}) {
  const { me } = player;

  if (!me) {
    const next = view.next;
    const home = next ? view.teamsById.get(next.homeTeamId) : null;
    const away = next ? view.teamsById.get(next.awayTeamId) : null;

    if (view.isFinished) {
      return (
        <section aria-label="Tournament status">
          <p className="kicker mb-2">Final results</p>
          <p className="t-large">This tournament is finished and results are locked.</p>
          {!player.watching ? (
            <p className="mt-3 t-regular text-muted">
              Played in this one?{" "}
              <button type="button" onClick={onPick} className="hover-line text-fg">
                Pick your name
              </button>{" "}
              to highlight your team.
            </p>
          ) : null}
        </section>
      );
    }

    return (
      <section aria-labelledby="action-heading">
        {next && home && away ? (
          <div>
            <p className="kicker mb-3 flex items-center gap-2">
              <span className="size-1.5 rounded-full bg-dot-green" aria-hidden="true" />
              {view.progress.played === 0 ? "First up on the table" : "On the table now"}
            </p>
            <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
              <div className="min-w-0">
                <h2 id="action-heading" className="flex flex-wrap items-center gap-2.5 t-xl">
                  <span className="inline-flex items-center gap-2">
                    <Monogram team={home} size="md" />
                    <span>{home.name}</span>
                  </span>
                  <span className="t-medium text-muted">vs</span>
                  <span className="inline-flex items-center gap-2">
                    <Monogram team={away} size="md" />
                    <span>{away.name}</span>
                  </span>
                </h2>
                <p className="mt-2 t-small text-muted">
                  {membersLabel(home)} · {membersLabel(away)}
                </p>
              </div>
              <div className="flex items-center gap-2 max-sm:w-full">
                <Button size="lg" onClick={() => onEnterScore(next)} className="max-sm:h-12 max-sm:flex-1 max-sm:px-5 max-sm:t-medium">
                  Enter score
                </Button>
                <Button
                  size="lg"
                  variant="outline"
                  onClick={onOpenReport}
                  className="max-sm:h-12 max-sm:px-4 max-sm:t-regular"
                >
                  Other match
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div>
            <p className="kicker mb-2">All matches played</p>
            <h2 id="action-heading" className="t-xl">
              Every fixture is in. The scorekeeper reopened the results for a check.
            </h2>
          </div>
        )}

        <div className="hairline hairline-soft mt-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pt-4">
          {player.watching ? (
            <p className="t-regular text-muted">
              Just watching ·{" "}
              <button type="button" onClick={onPick} className="hover-line text-fg">
                Playing? Pick your name
              </button>
            </p>
          ) : (
            <>
              <p className="t-regular text-muted">
                Playing in {view.tournament.name}? Highlight your team and prefill your name.
              </p>
              <div className="flex items-center gap-2">
                <Button size="sm" variant="outline" onClick={onPick}>
                  Pick your name
                </Button>
                <Button size="sm" variant="ghost" className="text-muted" onClick={player.watch}>
                  Just watching
                </Button>
              </div>
            </>
          )}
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
            {!view.isFinished ? (
              <button type="button" onClick={onRename} className="hover-line shrink-0 t-small text-muted">
                {hasDefaultName(team) ? "Name your team" : "Rename"}
              </button>
            ) : null}
          </p>
          <p className="t-regular text-muted tabular">
            {row && anyPlayed ? (
              <>
                {ordinal(row.rank)}
                {row.sharedRank ? " (shared)" : ""} · {row.points} pts · {row.won}W {row.lost}L ·{" "}
                {row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference} GD
              </>
            ) : (
              "No results yet"
            )}
          </p>
        </div>
      </div>

      <div className="hairline mt-7 pt-5">
        {view.isFinished ? (
          <div>
            <p className="kicker mb-2">Final result · results locked</p>
            <p className="t-xl">{row ? finishLine(row.rank, row.sharedRank, view.teams.length) : "The tournament is over."}</p>
          </div>
        ) : next && opponent ? (
          <>
            <p className="kicker mb-3 flex items-center gap-2">
              {next.ahead === 0 ? <span className="size-1.5 rounded-full bg-dot-green" aria-hidden="true" /> : null}
              <span>
                Your next match ·{" "}
                <span className="text-fg">
                  {next.ahead === 0
                    ? "you're up next"
                    : `${next.ahead} ${next.ahead === 1 ? "match" : "matches"} before yours`}
                </span>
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
                  {membersLabel(opponent) !== opponent.name ? (
                    <span className="block truncate t-small text-muted">{membersLabel(opponent)}</span>
                  ) : null}
                </span>
              </button>
              <Button size="lg" onClick={() => onEnterScore(next.match)} className="max-sm:w-full">
                Enter score
              </Button>
            </div>
            {later.length > 0 || view.matches.some((m) => !m.result && m.id !== next.match.id) ? (
              <div className="mt-5 flex flex-wrap items-center gap-2 t-small text-muted">
                <span>Played another one?</span>
                {later.map(({ match }) => {
                  const other = view.teamsById.get(opponentOf(match, team.id))!;
                  return (
                    <button
                      key={match.id}
                      type="button"
                      onClick={() => onEnterScore(match)}
                      aria-label={`Enter score against ${other.name}`}
                      className="inline-flex h-8 items-center gap-1.5 rounded-full bg-surface pr-3 pl-1.5 text-fg transition-colors hover:bg-surface-2"
                    >
                      <Monogram team={other} size="xs" />
                      <span className="max-w-36 truncate">{other.name}</span>
                    </button>
                  );
                })}
                <button type="button" onClick={onOpenReport} className="hover-line ml-1 text-muted hover:text-fg">
                  Any match
                </button>
              </div>
            ) : null}
          </>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="t-medium">All your matches are played. Nice work.</p>
            {view.next ? (
              <Button size="sm" variant="outline" onClick={onOpenReport}>
                Report another match
              </Button>
            ) : null}
          </div>
        )}
      </div>
    </section>
  );
}

/** How your team's tournament ended, in a line. */
function finishLine(rank: number, shared: boolean, teams: number) {
  if (rank === 1) return shared ? "Co-champions. Share the glory." : "Champions. Take a bow.";
  const place = `${ordinal(rank)}${shared ? " (shared)" : ""}`;
  if (rank <= 3) return `${place} place — on the podium.`;
  return `${place} of ${teams}. Thanks for playing — see you next tournament.`;
}

function ordinal(n: number) {
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${suffix}`;
}
