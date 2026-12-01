"use client";

import type { TournamentView } from "@/client/hooks/use-tournament-view";
import { hasDefaultName, involves, membersLabel, opponentOf, perspective, type Match, type Team } from "@/domain";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Trash } from "@/ui/icons";
import { Monogram } from "@/ui/monogram";
import { Sheet } from "@/ui/sheet";
import { describeTiebreak } from "../leaderboard/leaderboard";

export function TeamGrid({
  view,
  onSelect,
  onRemove,
  canRemove = true,
}: {
  view: TournamentView;
  onSelect: (team: Team) => void;
  /** Scorekeeper mode on an active tournament: shows a direct remove action per team. */
  onRemove?: (team: Team) => void;
  /** False when only 2 teams remain (minimum required for a tournament). */
  canRemove?: boolean;
}) {
  return (
    <div>
      <ul className="grid grid-cols-1 gap-x-6 sm:grid-cols-2">
        {view.standings.map((row, i) => (
          <li
            key={row.team.id}
            className="hairline hairline-soft flex items-center gap-2"
            style={{ ["--i" as string]: i }}
          >
            <button
              type="button"
              onClick={() => onSelect(row.team)}
              className="group flex min-w-0 flex-1 items-center gap-4 py-5 text-left"
            >
              <Monogram team={row.team} size="lg" />
              <span className="min-w-0 flex-1">
                <span className="hover-line block w-fit max-w-full truncate t-large">{row.team.name}</span>
                <span className="block truncate t-regular text-muted">{membersLabel(row.team)}</span>
              </span>
              <span className="shrink-0 text-right t-small text-muted tabular">
                {row.won}W · {row.lost}L
                <span className="block text-fg">{row.points} pts</span>
              </span>
            </button>
            {onRemove ? (
              <Button
                variant="ghost"
                size="icon"
                className="shrink-0 text-muted hover:text-red"
                disabled={!canRemove}
                aria-label={`Remove ${row.team.name}`}
                title={canRemove ? `Remove ${row.team.name}` : "A tournament needs at least 2 teams"}
                onClick={() => onRemove(row.team)}
              >
                <Trash />
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {onRemove && !canRemove ? (
        <p className="mt-4 t-small text-muted">At least 2 teams are needed to keep playing.</p>
      ) : null}
    </div>
  );
}

export function TeamSheet({
  team,
  view,
  isMyTeam = false,
  onClose,
  onSelectMatch,
  onRename,
  onRemove,
  canRemove = true,
}: {
  team: Team | null;
  view: TournamentView;
  isMyTeam?: boolean;
  onClose: () => void;
  onSelectMatch?: (match: Match) => void;
  onRename?: () => void;
  /** Scorekeeper mode on an active tournament: offers permanent removal from this sheet. */
  onRemove?: (team: Team) => void;
  canRemove?: boolean;
}) {
  const row = team ? view.standings.find((r) => r.team.id === team.id) : undefined;
  const fixtures = team ? view.matches.filter((m) => involves(m, team.id)).sort((a, b) => a.order - b.order) : [];
  const tiebreakNote = row && view.progress.played > 0 ? describeTiebreak(row, view.teamsById) : null;

  return (
    <Sheet
      open={Boolean(team)}
      onOpenChange={(open) => !open && onClose()}
      kicker={row ? `Rank ${row.sharedRank ? "=" : ""}${row.rank} · ${row.points} pts` : ""}
      title={team?.name ?? ""}
    >
      {team && row ? (
        <div className="space-y-8">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <Monogram team={team} size="xl" />
              <div>
                <p className="kicker">Players</p>
                {team.members.map((m) => (
                  <p key={m} className="t-large">
                    {m}
                  </p>
                ))}
              </div>
            </div>
            {isMyTeam && !view.isFinished && onRename ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  onClose();
                  onRename();
                }}
              >
                {hasDefaultName(team) ? "Name team" : "Rename"}
              </Button>
            ) : null}
          </div>

          {tiebreakNote ? (
            <p className="rounded-xs bg-surface px-4 py-3 t-small text-muted">{tiebreakNote}</p>
          ) : null}

          <dl className="grid grid-cols-4 gap-4 text-center">
            {[
              ["Played", row.played],
              ["Won", row.won],
              ["Lost", row.lost],
              ["Goal diff", row.goalDifference > 0 ? `+${row.goalDifference}` : row.goalDifference],
            ].map(([label, value]) => (
              <div key={label} className="hairline hairline-soft pt-3">
                <dt className="t-small text-muted">{label}</dt>
                <dd className="t-xl tabular">{value}</dd>
              </div>
            ))}
          </dl>

          <section>
            <h3 className="kicker mb-3">Matches</h3>
            <ul>
              {fixtures.map((match) => {
                const opponent = view.teamsById.get(opponentOf(match, team.id))!;
                const p = perspective(match, team.id);
                const interactive = Boolean(onSelectMatch && (p || !view.isFinished));
                const content = (
                  <>
                    <Monogram team={opponent} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-left">
                      <span className={cn(interactive && "hover-line", "block w-fit max-w-full truncate")}>
                        {opponent.name}
                      </span>
                      {membersLabel(opponent) !== opponent.name ? (
                        <span className="block truncate t-small text-muted">{membersLabel(opponent)}</span>
                      ) : null}
                    </span>
                    {p ? (
                      <span
                        className={cn(
                          "inline-flex min-w-16 justify-center rounded-xs px-2 py-1 t-regular tabular",
                          p.outcome === "win" ? "bg-inverse-bg text-inverse-fg" : "bg-surface text-muted",
                        )}
                      >
                        {p.outcome === "win" ? "W" : "L"} {p.goalsFor}–{p.goalsAgainst}
                      </span>
                    ) : (
                      <span className="rounded-full border border-fg/20 px-3 py-1 t-small text-muted group-hover:border-fg group-hover:text-fg">
                        {view.isFinished ? "Unplayed" : match.id === view.next?.id ? "Next · score" : "Enter score"}
                      </span>
                    )}
                  </>
                );

                return (
                  <li key={match.id} className="hairline hairline-soft">
                    {interactive ? (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onSelectMatch!(match);
                        }}
                        className="group flex w-full items-center gap-3 py-3 transition-colors"
                      >
                        {content}
                      </button>
                    ) : (
                      <div className="flex items-center gap-3 py-3">{content}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </section>

          {onRemove ? (
            <section className="hairline hairline-soft pt-6" aria-label="Scorekeeper actions">
              <p className="kicker mb-3">Scorekeeper</p>
              {canRemove ? (
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="min-w-0 flex-1">
                    <p className="t-regular">Remove from tournament</p>
                    <p className="t-small text-muted">
                      {row.played > 0
                        ? "Deletes their matches and voids all points won against them."
                        : "Deletes their scheduled matches from the tournament."}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="shrink-0 text-red"
                    onClick={() => {
                      onClose();
                      onRemove(team);
                    }}
                  >
                    <Trash /> Remove team
                  </Button>
                </div>
              ) : (
                <p className="t-small text-muted">Can&apos;t remove — a tournament needs at least 2 teams.</p>
              )}
            </section>
          ) : null}
        </div>
      ) : null}
    </Sheet>
  );
}
