"use client";

import { useState } from "react";
import type { Player } from "@/client/hooks/use-player";
import { useSignedName } from "@/client/hooks/use-signed-name";
import type { TournamentView } from "@/client/hooks/use-tournament-view";
import { membersLabel, resultFromWinner, sameResult, type Match, type Team } from "@/domain";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Input } from "@/ui/field";
import { ArrowLeft, Check } from "@/ui/icons";
import { Monogram } from "@/ui/monogram";
import { Sheet } from "@/ui/sheet";
import { scoreInWords } from "../matches/score-text";

export type ScoreSubmission = { match: Match; homeScore: number; awayScore: number; reason?: string; actor: string };
export type RemoveSubmission = { match: Match; reason: string; actor: string };

/** The usual suspects. "Other" asks for a few words instead. */
const REASONS = ["Wrong winner", "Wrong goal count"] as const;
const OTHER = "Other";
const WRONG_MATCH = "Entered on the wrong match";

/**
 * Unified, single-surface score entry.
 *
 * First to the target wins, so you only tap who won and the loser's goals —
 * both stay visible on one screen so fixing a single digit or switching the
 * winner never sends you through a multi-page wizard. Every save is signed
 * (with one-tap chips for the players in the match), edits require a reason,
 * and concurrent updates are surfaced instead of silently overwritten.
 */
export function ScoreEntrySheet({
  match,
  view,
  me,
  onClose,
  onSubmit,
  onRemove,
}: {
  match: Match | null;
  view: TournamentView;
  /** The player who picked their name, if any — prefills the signature. */
  me: Player | null;
  onClose: () => void;
  onSubmit: (submission: ScoreSubmission) => void;
  onRemove: (submission: RemoveSubmission) => void;
}) {
  return (
    <Sheet
      open={Boolean(match)}
      onOpenChange={(open) => !open && onClose()}
      kicker={
        match
          ? `Match #${match.order}${view.tournament.format.legs === 2 ? ` · Leg ${match.leg}` : ""} · first to ${view.tournament.format.targetScore}`
          : ""
      }
      title={match?.result ? "Change the score" : "Enter the score"}
    >
      {match ? (
        <ScoreEntryFlow
          key={match.id}
          match={match}
          view={view}
          me={me}
          onSubmit={onSubmit}
          onRemove={onRemove}
          onClose={onClose}
        />
      ) : null}
    </Sheet>
  );
}

function ScoreEntryFlow({
  match,
  view,
  me,
  onSubmit,
  onRemove,
  onClose,
}: {
  match: Match;
  view: TournamentView;
  me: Player | null;
  onSubmit: (submission: ScoreSubmission) => void;
  onRemove: (submission: RemoveSubmission) => void;
  onClose: () => void;
}) {
  const target = view.tournament.format.targetScore;
  const home = view.teamsById.get(match.homeTeamId);
  const away = view.teamsById.get(match.awayTeamId);

  // Snapshot the version & result we started editing from so live updates
  // don't silently defeat optimistic concurrency underneath the user.
  const [baseMatch, setBaseMatch] = useState<Match>(match);
  const current = baseMatch.result;
  const stale = match.version !== baseMatch.version;

  const [mode, setMode] = useState<"score" | "remove">("score");
  const [winner, setWinner] = useState<string | null>(
    current && home && away ? (current.homeScore > current.awayScore ? home.id : away.id) : null,
  );
  const [loserGoals, setLoserGoals] = useState<number | null>(
    current ? Math.min(current.homeScore, current.awayScore) : null,
  );
  const [reason, setReason] = useState<string | null>(null);
  const [otherReason, setOtherReason] = useState("");
  const [savedName, setSavedName] = useSignedName();
  const [name, setName] = useState(me?.name ?? savedName);

  if (!home || !away) return null;
  const isChange = Boolean(current);

  const winningTeam = winner === home.id ? home : winner === away.id ? away : null;
  const losingTeam = winningTeam ? (winningTeam.id === home.id ? away : home) : null;
  const pending = winningTeam && loserGoals !== null ? resultFromWinner(baseMatch, winningTeam.id, loserGoals, target) : null;
  const unchanged = Boolean(current && pending && sameResult(current, { ...pending, playedAt: current.playedAt }));
  const reasonText = reason === OTHER ? otherReason.trim() : reason;
  const signed = name.trim();
  const canSave = Boolean(pending && signed && !unchanged && (!isChange || reasonText));
  const matchPlayers = [...home.members, ...away.members];

  function loadLatest() {
    if (!home || !away) return;
    setBaseMatch(match);
    const live = match.result;
    setWinner(live ? (live.homeScore > live.awayScore ? home.id : away.id) : null);
    setLoserGoals(live ? Math.min(live.homeScore, live.awayScore) : null);
    setReason(null);
    setOtherReason("");
    setMode("score");
  }

  function remember() {
    setSavedName(signed);
  }

  function save() {
    if (!pending || !canSave) return;
    remember();
    onSubmit({ match: baseMatch, ...pending, reason: reasonText ?? undefined, actor: signed });
    onClose();
  }

  function remove() {
    if (!signed) return;
    remember();
    onRemove({ match: baseMatch, reason: WRONG_MATCH, actor: signed });
    onClose();
  }

  const myTeamId = me?.team.id ?? null;

  if (mode === "remove" && current) {
    return (
      <div className="space-y-6">
        {stale ? <StaleBanner liveMatch={match} view={view} onReload={loadLatest} /> : null}
        <div>
          <h3 className="t-h4 mb-2">Remove this result?</h3>
          <p className="t-regular text-muted">
            The match goes back to &ldquo;not played&rdquo;. Everyone will see that you removed it.
          </p>
        </div>
        <NamePicker value={name} onChange={setName} players={matchPlayers} />
        <Button size="lg" variant="danger" className="w-full" onClick={remove} disabled={!signed}>
          Remove result
        </Button>
        <button
          type="button"
          onClick={() => setMode("score")}
          className="hover-line inline-flex items-center gap-2 t-regular text-muted"
        >
          <ArrowLeft /> Back to score
        </button>
      </div>
    );
  }

  const homePreview = winner === home.id ? target : winner === away.id ? loserGoals : null;
  const awayPreview = winner === away.id ? target : winner === home.id ? loserGoals : null;

  return (
    <div className="space-y-4 sm:space-y-6">
      {stale ? <StaleBanner liveMatch={match} view={view} onReload={loadLatest} /> : null}

      {current ? (
        <p className="rounded-xs bg-surface px-4 py-2 t-regular">
          Currently: <span className="tabular">{scoreInWords(baseMatch, current, view.teamsById)}</span>
        </p>
      ) : null}

      {/* Step 1: Winner selection + live matchup scoreboard */}
      <div>
        <p className="kicker mb-2.5">Who won?</p>
        <div className="grid grid-cols-2 gap-2.5">
          <TeamChoice
            team={home}
            score={homePreview}
            isYou={home.id === myTeamId}
            selected={winner === home.id}
            onClick={() => setWinner(home.id)}
          />
          <TeamChoice
            team={away}
            score={awayPreview}
            isYou={away.id === myTeamId}
            selected={winner === away.id}
            onClick={() => setWinner(away.id)}
          />
        </div>
      </div>

      {/* Step 2: Loser's goals — stays visible right below so edits take one tap */}
      {losingTeam && winningTeam ? (
        <div className="hairline hairline-soft pt-4 sm:pt-5">
          <p className="kicker mb-2.5">
            How many goals did <span className="text-fg">{losingTeam.name}</span> score?
          </p>
          <div className={cn("grid gap-1.5 sm:gap-2", target <= 5 ? "grid-cols-5" : target <= 7 ? "grid-cols-7" : "grid-cols-5")}>
            {Array.from({ length: target }, (_, n) => (
              <button
                key={n}
                type="button"
                aria-pressed={loserGoals === n}
                onClick={() => setLoserGoals(n)}
                className={cn(
                  "flex h-10 items-center justify-center rounded-xs t-large tabular transition-[background-color,color,transform] duration-150 active:scale-95 sm:h-12 sm:t-xl",
                  loserGoals === n ? "bg-inverse-bg text-inverse-fg" : "bg-surface hover:bg-surface-2",
                )}
              >
                {n}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <p className="t-small text-muted">
          Tap the winning team above to set them to {target}, then pick the other team&apos;s goals.
        </p>
      )}

      {/* Step 3: Confirmation, reason (for edits), signature & Save */}
      {winningTeam && losingTeam && loserGoals !== null ? (
        <div className="hairline hairline-soft space-y-4 pt-4 sm:space-y-5 sm:pt-5">
          <div className="flex items-center gap-3 rounded-xs bg-surface px-3.5 py-2.5 sm:px-4 sm:py-3.5">
            <Monogram team={winningTeam} size="sm" />
            <div className="min-w-0">
              <p className="t-medium sm:t-large">
                {winningTeam.name} win <span className="tabular">{target}–{loserGoals}</span>
              </p>
              <p className="t-small text-muted">against {losingTeam.name}</p>
            </div>
          </div>

          {isChange ? (
            <fieldset>
              <legend className="kicker mb-2.5">What was wrong?</legend>
              <div className="flex flex-wrap gap-2">
                {[...REASONS, OTHER].map((option) => (
                  <Chip key={option} selected={reason === option} onClick={() => setReason(option)}>
                    {option}
                  </Chip>
                ))}
              </div>
              {reason === OTHER ? (
                <Input
                  value={otherReason}
                  onChange={(e) => setOtherReason(e.target.value)}
                  placeholder="A few words"
                  maxLength={140}
                  autoFocus
                  aria-label="What was wrong?"
                  className="mt-2"
                />
              ) : null}
            </fieldset>
          ) : null}

          <NamePicker value={name} onChange={setName} players={matchPlayers} />

          {isChange ? (
            <p className="t-small text-muted">
              Everyone will see this change, with your name and reason. It&apos;s marked{" "}
              <span className="text-fg">Edited</span>.
            </p>
          ) : null}
          {unchanged ? <p className="t-small text-muted">That&apos;s already the score — pick a different score or winner.</p> : null}

          <Button size="lg" className="w-full" onClick={save} disabled={!canSave}>
            {isChange ? "Save change" : "Save score"}
          </Button>
        </div>
      ) : null}

      {current ? (
        <div className="hairline hairline-soft pt-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="t-small text-muted">{WRONG_MATCH}?</p>
            <Button variant="outline" size="sm" className="text-red" onClick={() => setMode("remove")}>
              Remove this result
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}

function StaleBanner({
  liveMatch,
  view,
  onReload,
}: {
  liveMatch: Match;
  view: TournamentView;
  onReload: () => void;
}) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xs bg-pink px-4 py-3 text-black">
      <div className="min-w-0 flex-1">
        <p className="t-regular">Someone just updated this match.</p>
        <p className="t-small opacity-80">
          {liveMatch.result
            ? `Latest: ${scoreInWords(liveMatch, liveMatch.result, view.teamsById)}.`
            : "The result was just removed."}
        </p>
      </div>
      <Button
        size="sm"
        variant="outline"
        onClick={onReload}
        className="border-black text-black hover:bg-black hover:text-white"
      >
        Load latest
      </Button>
    </div>
  );
}

function NamePicker({
  value,
  onChange,
  players,
}: {
  value: string;
  onChange: (value: string) => void;
  players: string[];
}) {
  const normalized = value.trim().toLowerCase();
  return (
    <div className="space-y-2.5">
      <label className="block">
        <span className="kicker">Your name</span>
        <Input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Tap your name below or type it"
          maxLength={40}
          autoComplete="name"
          required
        />
      </label>
      <div className="flex flex-wrap gap-1.5" aria-label="Players in this match">
        {players.map((player) => {
          const active = normalized === player.toLowerCase();
          return (
            <button
              key={player}
              type="button"
              aria-pressed={active}
              onClick={() => onChange(player)}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full px-3 t-small transition-[background-color,color,transform] duration-150 active:scale-[0.98]",
                active ? "bg-inverse-bg text-inverse-fg" : "bg-surface text-muted hover:bg-surface-2 hover:text-fg",
              )}
            >
              {active ? <Check size="0.85em" /> : null}
              {player}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "inline-flex h-9 items-center rounded-full px-4 t-regular transition-[background-color,color,transform] duration-150 active:scale-[0.98]",
        selected ? "bg-inverse-bg text-inverse-fg" : "bg-surface hover:bg-surface-2",
      )}
    >
      {children}
    </button>
  );
}

function TeamChoice({
  team,
  score,
  selected,
  isYou,
  onClick,
}: {
  team: Team;
  score: number | null;
  selected: boolean;
  isYou: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "flex min-h-24 flex-col items-start justify-between gap-2.5 rounded-xs p-3 text-left transition-[background-color,color,transform] duration-150 active:scale-[0.98] sm:min-h-32 sm:gap-4 sm:p-3.5",
        selected ? "bg-inverse-bg text-inverse-fg" : "bg-surface hover:bg-surface-2",
      )}
    >
      <span className="flex w-full items-start justify-between gap-2">
        <Monogram team={team} size="md" />
        <span className="flex flex-col items-end">
          {score !== null ? (
            <span className="t-h3 leading-none tabular">{score}</span>
          ) : isYou ? (
            <span className={cn("t-small", selected ? "opacity-75" : "text-muted")}>You</span>
          ) : null}
          {score !== null && selected ? (
            <span className="mt-1 t-small opacity-75">Winner</span>
          ) : null}
        </span>
      </span>
      <span className="min-w-0 w-full">
        <span className="block truncate t-medium">{team.name}</span>
        {membersLabel(team) !== team.name ? (
          <span className={cn("block truncate t-small", selected ? "opacity-75" : "text-muted")}>
            {membersLabel(team)}
          </span>
        ) : null}
      </span>
    </button>
  );
}
