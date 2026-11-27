"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { useScorekeeperName } from "@/client/hooks/use-scorekeeper";
import type { TournamentView } from "@/client/hooks/use-tournament-view";
import { loserId, membersLabel, resultFromWinner, winnerId, type Match, type Team } from "@/domain";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Input } from "@/ui/field";
import { ArrowLeft } from "@/ui/icons";
import { Monogram } from "@/ui/monogram";
import { Sheet } from "@/ui/sheet";

type Step = "winner" | "goals" | "confirm";

export type ScoreSubmission = { match: Match; homeScore: number; awayScore: number; reason?: string };

/**
 * Two taps to a valid result: first to the target wins, so we only ask who
 * won and how many goals the loser scored. Invalid scores can't be entered,
 * and the confirmation names the winner in words — that catches the most
 * common mistake (swapped teams) before it reaches the leaderboard.
 */
export function ScoreEntrySheet({
  match,
  view,
  onClose,
  onSubmit,
  onClear,
}: {
  match: Match | null;
  view: TournamentView;
  onClose: () => void;
  onSubmit: (submission: ScoreSubmission) => void;
  onClear: (match: Match, reason?: string) => void;
}) {
  return (
    <Sheet
      open={Boolean(match)}
      onOpenChange={(open) => !open && onClose()}
      kicker={match ? `Match #${match.order} · first to ${view.tournament.format.targetScore}` : ""}
      title={match?.result ? "Correct the result" : "Enter result"}
    >
      {match ? (
        <ScoreEntryFlow key={match.id} match={match} view={view} onSubmit={onSubmit} onClear={onClear} onClose={onClose} />
      ) : null}
    </Sheet>
  );
}

function ScoreEntryFlow({
  match,
  view,
  onSubmit,
  onClear,
  onClose,
}: {
  match: Match;
  view: TournamentView;
  onSubmit: (submission: ScoreSubmission) => void;
  onClear: (match: Match, reason?: string) => void;
  onClose: () => void;
}) {
  const target = view.tournament.format.targetScore;
  const home = view.teamsById.get(match.homeTeamId)!;
  const away = view.teamsById.get(match.awayTeamId)!;
  const isCorrection = Boolean(match.result);

  const [step, setStep] = useState<Step>("winner");
  const [winner, setWinner] = useState<string | null>(winnerId(match));
  const [loserGoals, setLoserGoals] = useState<number | null>(
    match.result ? Math.min(match.result.homeScore, match.result.awayScore) : null,
  );
  const [reason, setReason] = useState("");
  const [actor, setActor] = useScorekeeperName();

  const winningTeam = winner === home.id ? home : winner === away.id ? away : null;
  const losingTeam = winningTeam ? (winningTeam.id === home.id ? away : home) : null;
  const previousWinner = match.result ? view.teamsById.get(winnerId(match)!) : null;
  const previousLoser = match.result ? view.teamsById.get(loserId(match)!) : null;

  function submit() {
    if (!winningTeam || loserGoals === null) return;
    const { homeScore, awayScore } = resultFromWinner(match, winningTeam.id, loserGoals, target);
    onSubmit({ match, homeScore, awayScore, reason: reason.trim() || undefined });
    onClose();
  }

  return (
    <div>
      {isCorrection && previousWinner && previousLoser ? (
        <p className="mb-6 rounded-xs bg-pink px-4 py-3 t-regular text-black">
          Currently recorded: <span className="tabular">{previousWinner.name} won {target}–{Math.min(match.result!.homeScore, match.result!.awayScore)}</span>.
          Corrections are logged publicly.
        </p>
      ) : null}

      <StepIndicator step={step} />

      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={step}
          initial={{ opacity: 0, x: 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
        >
          {step === "winner" ? (
            <div>
              <h3 className="t-h4 mb-6">Who won?</h3>
              <div className="grid grid-cols-2 gap-3">
                {[home, away].map((team) => (
                  <TeamChoice
                    key={team.id}
                    team={team}
                    selected={winner === team.id}
                    onClick={() => {
                      setWinner(team.id);
                      setStep("goals");
                    }}
                  />
                ))}
              </div>
            </div>
          ) : null}

          {step === "goals" && losingTeam ? (
            <div>
              <h3 className="t-h4 mb-2">How many goals did {losingTeam.name} score?</h3>
              <p className="mb-6 t-regular text-muted">
                {winningTeam?.name} reached {target}.
              </p>
              <div className="grid grid-cols-5 gap-2">
                {Array.from({ length: target }, (_, n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      setLoserGoals(n);
                      setStep("confirm");
                    }}
                    className={cn(
                      "aspect-square rounded-xs t-xl tabular transition-[background-color,color,transform] duration-200 active:scale-95",
                      loserGoals === n ? "bg-inverse-bg text-inverse-fg" : "bg-surface hover:bg-surface-2",
                    )}
                  >
                    {n}
                  </button>
                ))}
              </div>
              <BackButton onClick={() => setStep("winner")} />
            </div>
          ) : null}

          {step === "confirm" && winningTeam && losingTeam && loserGoals !== null ? (
            <div>
              <div className="mb-8 flex items-center gap-4">
                <Monogram team={winningTeam} size="xl" />
                <div className="min-w-0">
                  <p className="kicker">Confirm result</p>
                  <p className="t-h4">
                    {winningTeam.name} win <span className="tabular">{target}–{loserGoals}</span>
                  </p>
                  <p className="t-regular text-muted">against {losingTeam.name}</p>
                </div>
              </div>

              <div className="space-y-6">
                {isCorrection ? (
                  <label className="block">
                    <span className="kicker">Why the change? (optional, shown in history)</span>
                    <Input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. scores were swapped" maxLength={140} />
                  </label>
                ) : null}
                <label className="block">
                  <span className="kicker">Signed by (optional)</span>
                  <Input value={actor} onChange={(e) => setActor(e.target.value)} placeholder="Your name" maxLength={40} autoComplete="given-name" />
                </label>
              </div>

              <Button size="lg" className="mt-8 w-full" onClick={submit}>
                Save result
              </Button>
              <BackButton onClick={() => setStep("goals")} />
            </div>
          ) : null}
        </motion.div>
      </AnimatePresence>

      {isCorrection ? (
        <div className="hairline hairline-soft mt-12 pt-6">
          <p className="mb-3 t-small text-muted">Played by mistake, or entered on the wrong match?</p>
          <Button
            variant="outline"
            size="sm"
            className="text-red"
            onClick={() => {
              onClear(match, reason.trim() || undefined);
              onClose();
            }}
          >
            Clear this result
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function TeamChoice({ team, selected, onClick }: { team: Team; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cn(
        "flex min-h-44 flex-col items-start justify-between gap-6 rounded-xs p-4 text-left transition-[background-color,color,transform] duration-200 active:scale-[0.98]",
        selected ? "bg-inverse-bg text-inverse-fg" : "bg-surface hover:bg-surface-2",
      )}
    >
      <Monogram team={team} size="lg" />
      <span className="min-w-0">
        <span className="block t-large">{team.name}</span>
        <span className={cn("block t-small", selected ? "opacity-70" : "text-muted")}>{membersLabel(team)}</span>
      </span>
    </button>
  );
}

function StepIndicator({ step }: { step: Step }) {
  const steps: Step[] = ["winner", "goals", "confirm"];
  const current = steps.indexOf(step);
  return (
    <div className="mb-6 flex gap-1.5" aria-label={`Step ${current + 1} of 3`}>
      {steps.map((s, i) => (
        <span
          key={s}
          className={cn("h-0.5 flex-1 transition-colors duration-500", i <= current ? "bg-fg" : "bg-fg/15")}
        />
      ))}
    </div>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="hover-line mt-6 inline-flex items-center gap-2 t-regular text-muted">
      <ArrowLeft /> Back
    </button>
  );
}
