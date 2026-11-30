"use client";

import { AnimatePresence, motion } from "motion/react";
import { useId, useState, type FormEvent } from "react";
import { errorField } from "@/client/hooks/use-registration";
import { TeamEntrySchema, type TeamEntryInput } from "@/contracts";
import {
  alreadyInMessage,
  defaultTeamName,
  hasDefaultName,
  pickColor,
  resolveTeamName,
  rosterConflicts,
  uniqueShortName,
  type Team,
  type TeamColor,
} from "@/domain";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Field, Input } from "@/ui/field";
import { Monogram } from "@/ui/monogram";
import { ColorPicker } from "./color-picker";

type Copy = { player1: string; player1Hint: string; player2: string; player2Hint: string; required: string };

const COPY: Record<"self" | "scorekeeper", Copy> = {
  self: {
    player1: "Your name",
    player1Hint: "Your full name, so everyone knows who's who.",
    player2: "Teammate",
    player2Hint: "Playing solo or not sure yet? Leave it empty; you can add them later.",
    required: "Add your name",
  },
  scorekeeper: {
    player1: "Player 1",
    player1Hint: "Full names work best.",
    player2: "Player 2",
    player2Hint: "Leave empty for a solo player.",
    required: "Add a player",
  },
};

/**
 * One team: who plays, what it's called (optional) and its colour, with a
 * live preview of the tile it gets on every screen. Problems that can be
 * known up front (a player already on another team, a taken name) show while
 * typing; the server re-checks everything on save.
 */
export function TeamEntryForm({
  others,
  initial,
  variant,
  suggestedName = "",
  submitLabel,
  pendingLabel,
  pending,
  error,
  onSubmit,
  onCancel,
  footnote,
  autoFocus = false,
}: {
  /** Every other team in the tournament, for conflicts and taken colours. */
  others: Team[];
  /** Prefill when changing an existing entry. */
  initial?: Pick<Team, "name" | "members" | "color">;
  variant: "self" | "scorekeeper";
  /** Prefills the first player for a new entry (the name this device signed with before). */
  suggestedName?: string;
  submitLabel: string;
  pendingLabel: string;
  pending: boolean;
  /** The last failed save, shown at its field when the server points at one. */
  error: unknown;
  onSubmit: (entry: TeamEntryInput) => void;
  onCancel?: () => void;
  footnote?: string;
  autoFocus?: boolean;
}) {
  const copy = COPY[variant];
  const id = useId();
  const [player1, setPlayer1] = useState(initial?.members[0] ?? suggestedName);
  const [player2, setPlayer2] = useState(initial?.members[1] ?? "");
  const [name, setName] = useState(initial && !hasDefaultName(initial) ? initial.name : "");
  const [color, setColor] = useState<TeamColor>(() => initial?.color ?? pickColor(undefined, others));
  const [submitted, setSubmitted] = useState(false);
  // A server error is about what was sent; once anything changes it's stale.
  const [dismissedError, setDismissedError] = useState<unknown>(null);
  const serverError = error && error !== dismissedError ? error : null;
  const edit = <T,>(set: (value: T) => void) => (value: T) => {
    set(value);
    setDismissedError(error);
  };

  const members = [player1, player2].map((p) => p.trim()).filter(Boolean);
  const entry: TeamEntryInput = { name: name.trim(), members, color };
  // The colour another team just took is no longer ours to keep.
  const takenBy = new Map(others.map((t) => [t.color, t.name]));
  const effectiveColor = pickColor(color, others);

  const resolvedName = members.length ? resolveTeamName(members, name, others.map((t) => t.name)) : "";
  const preview = {
    name: resolvedName || "Your team",
    shortName: resolvedName ? uniqueShortName(resolvedName, others.map((t) => t.shortName)) : "?",
    color: effectiveColor,
  };

  const field = errorField(serverError);
  const nameConflict = rosterConflicts(entry, others).find((c) => c.field === "name");
  const player1Taken = alreadyInMessage(others, player1);
  const player2Taken = alreadyInMessage(others, player2);
  const samePlayer = Boolean(player2.trim()) && player1.trim().toLowerCase() === player2.trim().toLowerCase();
  const serverMessage = (path: string) => (field === path ? messageOf(serverError) : undefined);
  const errors = {
    player1: !player1.trim()
      ? submitted
        ? copy.required
        : undefined
      : (player1Taken ?? serverMessage("members.0")),
    player2: samePlayer ? "That's the same person twice." : (player2Taken ?? serverMessage("members.1")),
    name: nameConflict?.message ?? serverMessage("name"),
  };
  const general = serverError && !field ? messageOf(serverError) : undefined;
  const valid = TeamEntrySchema.safeParse(entry).success && !errors.player1 && !errors.player2 && !errors.name;

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setSubmitted(true);
    if (!valid || pending) {
      // Focus the first problem once its error has rendered.
      requestAnimationFrame(() => form.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus());
      return;
    }
    onSubmit({ ...entry, color: effectiveColor });
  }

  return (
    <form onSubmit={submit} noValidate aria-describedby={`${id}-preview`}>
      <div
        id={`${id}-preview`}
        className="flex items-center gap-4 rounded-xs bg-surface px-4 py-4 transition-colors duration-300 md:gap-5 md:px-5"
        aria-live="polite"
      >
        <motion.span
          key={preview.color}
          initial={{ scale: 0.85, rotate: -6 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 420, damping: 18 }}
          className="inline-flex"
        >
          <Monogram team={preview} size="lg" />
        </motion.span>
        <div className="min-w-0">
          <p className="kicker">On the scoreboard</p>
          <p className={cn("truncate t-large", !resolvedName && "text-muted")}>{preview.name}</p>
          <p className="truncate t-small text-muted">{members.length ? members.join(" & ") : "Players show up here"}</p>
        </div>
      </div>

      <div className="mt-8 grid gap-x-6 gap-y-7 md:grid-cols-2">
        <Field label={copy.player1} hint={copy.player1Hint} error={errors.player1}>
          <Input
            value={player1}
            onChange={(e) => edit(setPlayer1)(e.target.value)}
            placeholder="First and last name"
            autoComplete={variant === "self" ? "name" : "off"}
            autoCapitalize="words"
            maxLength={40}
            autoFocus={autoFocus}
            invalid={Boolean(errors.player1)}
          />
        </Field>
        <Field
          label={
            <>
              {copy.player2} <span className="text-muted/70">(optional)</span>
            </>
          }
          hint={copy.player2Hint}
          error={errors.player2}
        >
          <Input
            value={player2}
            onChange={(e) => edit(setPlayer2)(e.target.value)}
            placeholder="First and last name"
            autoComplete="off"
            autoCapitalize="words"
            maxLength={40}
            invalid={Boolean(errors.player2)}
          />
        </Field>
        <Field
          className="md:col-span-2"
          label={
            <>
              Team name <span className="text-muted/70">(optional)</span>
            </>
          }
          hint={
            members.length
              ? `Leave it empty to play as ${defaultTeamName(members)}.`
              : "Leave it empty to play under your own names."
          }
          error={errors.name}
        >
          <Input
            value={name}
            onChange={(e) => edit(setName)(e.target.value)}
            placeholder={members.length ? defaultTeamName(members) : "e.g. Pixel Pushers"}
            autoComplete="off"
            maxLength={40}
            invalid={Boolean(errors.name)}
          />
        </Field>
        <fieldset className="md:col-span-2">
          <legend className="kicker mb-3">Colour</legend>
          <ColorPicker value={effectiveColor} onChange={edit(setColor)} takenBy={takenBy} />
        </fieldset>
      </div>

      <AnimatePresence initial={false}>
        {general ? (
          <motion.p
            role="alert"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="mt-8 rounded-xs bg-pink px-4 py-3 t-regular text-black"
          >
            {general}
          </motion.p>
        ) : null}
      </AnimatePresence>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" className="max-sm:w-full" disabled={pending}>
          {pending ? pendingLabel : submitLabel}
        </Button>
        {onCancel ? (
          <Button variant="ghost" size="lg" className="max-sm:w-full" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
        ) : null}
      </div>
      {footnote ? <p className="mt-4 max-w-[52ch] t-small text-muted">{footnote}</p> : null}
    </form>
  );
}

function messageOf(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong. Please try again.";
}
