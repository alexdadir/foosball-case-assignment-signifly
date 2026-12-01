"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useId, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { findSignedUpPlayer, parseNames } from "@/domain";
import { cn } from "@/ui/cn";
import { Close } from "@/ui/icons";

/**
 * A list of names, built the quick way: type one and press Enter (or a
 * comma), or paste a whole list straight from Slack or a spreadsheet, one
 * per line or comma-separated. Each name becomes a chip you can take off
 * again. Repeats are caught as you type, never silently dropped.
 */
export function NamesInput({
  value,
  onChange,
  label,
  hint,
  error,
  max,
  taken = [],
  autoFocus = false,
  placeholder = "Type a name, press Enter. Or paste a list.",
}: {
  value: string[];
  onChange: (names: string[]) => void;
  label: string;
  hint?: string;
  error?: string;
  /** No more names fit (the draw's limit). */
  max: number;
  /** Names already on the list elsewhere (players signed up), which can't be added again. */
  taken?: Array<{ name: string }>;
  autoFocus?: boolean;
  placeholder?: string;
}) {
  const id = useId();
  const reduce = useReducedMotion();
  const inputRef = useRef<HTMLInputElement>(null);
  const [draft, setDraft] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const full = value.length >= max;

  /** Adds what fits; says what didn't (a repeat, someone already signed up, the limit). */
  function add(names: string[]) {
    const next = [...value];
    const problems: string[] = [];
    for (const name of names) {
      const repeat = findSignedUpPlayer(next.map((n) => ({ name: n })), name);
      const already = findSignedUpPlayer(taken, name);
      if (repeat) {
        problems.push(`${repeat.name} is already on the list.`);
        setFlash(repeat.name);
      } else if (already) {
        problems.push(`${already.name} has already signed up.`);
      } else if (next.length >= max) {
        problems.push(`That's the limit: ${max} players make ${max / 2} teams.`);
        break;
      } else {
        next.push(name.slice(0, 40));
      }
    }
    if (next.length !== value.length) onChange(next);
    setNotice(problems[0] ?? null);
  }

  function commitDraft() {
    if (!draft.trim()) return;
    add(parseNames(draft));
    setDraft("");
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      commitDraft();
    } else if (event.key === "Backspace" && !draft && value.length) {
      // Like a mail client's "To" field: backspace on an empty input takes the last name back into the field.
      event.preventDefault();
      setDraft(value[value.length - 1]);
      onChange(value.slice(0, -1));
    }
  }

  function onPaste(event: ClipboardEvent<HTMLInputElement>) {
    const text = event.clipboardData.getData("text");
    if (!/[\n,;\t]/.test(text)) return; // A single name pastes like normal text.
    event.preventDefault();
    add(parseNames(`${draft}\n${text}`));
    setDraft("");
  }

  const message = error ?? notice;

  return (
    <div>
      <label htmlFor={id} className="kicker flex items-baseline justify-between gap-4">
        <span>{label}</span>
        <span className="tabular normal-case">
          {value.length}
          <span className="text-muted"> / {max}</span>
        </span>
      </label>

      <div
        className={cn(
          "mt-2 flex min-h-12 cursor-text flex-wrap items-center gap-1.5 border-b py-2 transition-colors",
          error ? "border-red focus-within:border-red" : "border-fg/30 focus-within:border-fg",
        )}
        onClick={() => inputRef.current?.focus()}
      >
        <AnimatePresence initial={false}>
          {value.map((name) => (
            <motion.span
              key={name}
              layout={!reduce}
              initial={reduce ? false : { opacity: 0, scale: 0.8 }}
              animate={
                flash === name && !reduce
                  ? { opacity: 1, scale: [1, 1.08, 1], x: [0, -3, 3, -2, 0] }
                  : { opacity: 1, scale: 1 }
              }
              exit={{ opacity: 0, scale: 0.8, transition: { duration: 0.15 } }}
              transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
              onAnimationComplete={() => flash === name && setFlash(null)}
              className="inline-flex max-w-full items-center gap-1 rounded-full bg-surface py-1 pr-1 pl-3 t-regular"
            >
              <span className="truncate">{name}</span>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onChange(value.filter((n) => n !== name));
                  setNotice(null);
                }}
                className="inline-flex size-6 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-fg/10 hover:text-fg"
                aria-label={`Remove ${name}`}
              >
                <Close size={14} />
              </button>
            </motion.span>
          ))}
        </AnimatePresence>
        <input
          ref={inputRef}
          id={id}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            if (notice) setNotice(null);
          }}
          onKeyDown={onKeyDown}
          onPaste={onPaste}
          onBlur={commitDraft}
          disabled={full && !draft}
          placeholder={full ? "Full: every spot is taken" : value.length ? "Add another…" : placeholder}
          maxLength={40}
          autoComplete="off"
          autoCapitalize="words"
          autoFocus={autoFocus}
          enterKeyHint="enter"
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={`${id}-hint`}
          className="min-w-[12ch] flex-1 bg-transparent py-1 t-large outline-none placeholder:text-muted/60 disabled:cursor-not-allowed"
        />
      </div>

      <p id={`${id}-hint`} aria-live="polite" className={cn("mt-1.5 t-small", error ? "text-red" : notice ? "text-fg" : "text-muted")}>
        {message ?? hint}
      </p>
    </div>
  );
}
