"use client";

import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import type { Player } from "@/client/hooks/use-player";
import { useSignedName } from "@/client/hooks/use-signed-name";
import type { TournamentView } from "@/client/hooks/use-tournament-view";
import { membersLabel, resultFromWinner, sameResult, type Match, type Team } from "@/domain";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Input } from "@/ui/field";
import { ArrowLeft } from "@/ui/icons";
import { Monogram } from "@/ui/monogram";
import { Sheet } from "@/ui/sheet";
import { scoreInWords } from "../matches/score-text";

type Step = "winner" | "goals" | "confirm" | "remove";

export type ScoreSubmission = { match: Match; homeScore: number; awayScore: number; reason?: string; actor: string };
export type RemoveSubmission = { match: Match; reason: string; actor: string };

/** The usual suspects. "Other" asks for a few words instead. */
const REASONS = ["Wrong winner", "Wrong goal count"] as const;
const OTHER = "Other";
const WRONG_MATCH = "Entered on the wrong match";

/**
 * Anyone can enter or fix a score, but never silently.
 *
 * Two taps to a valid result: first to the target wins, so we only ask who
 * won and how many goals the loser scored. Invalid scores can't be entered,
 * and the confirmation names the winner in words, which catches swapped
 * teams. Every save is signed with a name; changing or removing a score
 * also needs a reason, and says plainly that everyone will see it.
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
      kicker={match ? `Match #${match.order} · first to ${view.tournament.format.targetScore}` : ""}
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
  const home = view.teamsById.get(match.homeTeamId)!;
  const away = view.teamsById.get(match.awayTeamId)!;
  const current = match.result;
  const isChange = Boolean(current);

  const [step, setStep] = useState<Step>("winner");
  const [winner, setWinner] = useState<string | null>(
    current ? (current.homeScore > current.awayScore ? home.id : away.id) : null,
  );
  const [loserGoals, setLoserGoals] = useState<number | null>(
    current ? Math.min(current.homeScore, current.awayScore) : null,
  );
  const [reason, setReason] = useState<string | null>(null);
  const [otherReason, setOtherReason] = useState("");
  const [savedName, setSavedName] = useSignedName();
  const [name, setName] = useState(me?.name ?? savedName);

  const winningTeam = winner === home.id ? home : winner === away.id ? away : null;
  const losingTeam = winningTeam ? (winningTeam.id === home.id ? away : home) : null;
  const pending = winningTeam && loserGoals !== null ? resultFromWinner(match, winningTeam.id, loserGoals, target) : null;
  const unchanged = Boolean(current && pending && sameResult(current, { ...pending, playedAt: current.playedAt }));
  const reasonText = reason === OTHER ? otherReason.trim() : reason;
  const signed = name.trim();
  const canSave = Boolean(pending && signed && !unchanged && (!isChange || reasonText));

  function remember() {
    setSavedName(signed);
  }

  function save() {
    if (!pending || !canSave) return;
    remember();
    onSubmit({ match, ...pending, reason: reasonText ?? undefined, actor: signed });
    onClose();
  }

  function remove() {
    if (!signed) return;
    remember();
    onRemove({ match, reason: WRONG_MATCH, actor: signed });
    onClose();
  }

  const myTeamId = me?.team.id ?? null;

  return (
    <div>
      {current ? (
        <p className="mb-6 rounded-xs bg-surface px-4 py-3 t-regular">
          Currently: <span className="tabular">{scoreInWords(match, current, view.teamsById)}</span>
        </p>
      ) : null}

      {step !== "remove" ? <StepIndicator step={step} /> : null}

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
                    isYou={team.id === myTeamId}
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
                  <p className="kicker">{isChange ? "New score" : "Confirm score"}</p>
                  <p className="t-h4">
                    {winningTeam.name} win <span className="tabular">{target}–{loserGoals}</span>
                  </p>
                  <p className="t-regular text-muted">against {losingTeam.name}</p>
                </div>
              </div>

              <div className="space-y-6">
                {isChange ? (
                  <fieldset>
                    <legend className="kicker mb-3">What was wrong?</legend>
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
                      />
                    ) : null}
                  </fieldset>
                ) : null}

                <NameField value={name} onChange={setName} />

                {isChange ? (
                  <p className="t-regular text-muted">
                    Everyone will see this change, with your name and reason. It&apos;s marked{" "}
                    <span className="text-fg">Edited</span>.
                  </p>
                ) : null}
                {unchanged ? <p className="t-regular text-muted">That&apos;s already the score.</p> : null}
              </div>

              <Button size="lg" className="mt-8 w-full" onClick={save} disabled={!canSave}>
                {isChange ? "Save change" : "Save score"}
              </Button>
              <BackButton onClick={() => setStep("goals")} />
            </div>
          ) : null}

          {step === "remove" && current ? (
            <div>
              <h3 className="t-h4 mb-2">Remove this result?</h3>
              <p className="mb-8 t-regular text-muted">
                The match goes back to &ldquo;not played&rdquo;. Everyone will see that you removed it.
              </p>
              <NameField value={name} onChange={setName} />
              <Button size="lg" variant="danger" className="mt-8 w-full" onClick={remove} disabled={!signed}>
                Remove result
              </Button>
              <BackButton onClick={() => setStep("winner")} />
            </div>
          ) : null}
        </motion.div>
      </AnimatePresence>

      {current && step !== "remove" ? (
        <div className="hairline hairline-soft mt-12 pt-6">
          <p className="mb-3 t-small text-muted">{WRONG_MATCH}?</p>
          <Button variant="outline" size="sm" className="text-red" onClick={() => setStep("remove")}>
            Remove this result
          </Button>
        </div>
      ) : null}
    </div>
  );
}

function NameField({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  return (
    <label className="block">
      <span className="kicker">Your name</span>
      <Input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder="So everyone knows who entered it"
        maxLength={40}
        autoComplete="name"
        required
      />
    </label>
  );
}

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "inline-flex h-10 items-center rounded-full px-4 t-regular transition-[background-color,color,transform] duration-200 active:scale-[0.98]",
        selected ? "bg-inverse-bg text-inverse-fg" : "bg-surface hover:bg-surface-2",
      )}
    >
      {children}
    </button>
  );
}

function TeamChoice({
  team,
  selected,
  isYou,
  onClick,
}: {
  team: Team;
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
        "flex min-h-44 flex-col items-start justify-between gap-6 rounded-xs p-4 text-left transition-[background-color,color,transform] duration-200 active:scale-[0.98]",
        selected ? "bg-inverse-bg text-inverse-fg" : "bg-surface hover:bg-surface-2",
      )}
    >
      <span className="flex w-full items-start justify-between gap-2">
        <Monogram team={team} size="lg" />
        {isYou ? <span className={cn("t-small", selected ? "opacity-70" : "text-muted")}>You</span> : null}
      </span>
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
