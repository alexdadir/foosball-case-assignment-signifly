"use client";

import { AnimatePresence, motion } from "motion/react";
import { useMemo, useState } from "react";
import { isPast } from "@/domain";
import { cn } from "@/ui/cn";
import { useClientNow } from "@/ui/use-is-client";
import { deadlinePresets, formatCountdown, formatDeadline, fromLocalInput, toLocalInput } from "./deadline";

/**
 * When sign-ups close: no deadline, one of a few office-shaped presets
 * (tomorrow at lunch, Friday afternoon, a week out) or any time you pick.
 * The value is an ISO instant or null.
 */
export function DeadlinePicker({
  value,
  onChange,
  error,
  committed,
  noDeadline = "Open until you close them.",
}: {
  value: string | null;
  onChange: (value: string | null) => void;
  error?: string;
  /** The saved deadline. When it has passed, that's a fact ("closed"), not a mistake to flag. */
  committed?: string | null;
  /** What "No deadline" means here: team sign-ups stay open during play; a random draw's close at the draw. */
  noDeadline?: string;
}) {
  // Presets depend on the viewer's clock and time zone, so they appear after hydration.
  const clock = useClientNow(15_000);
  const isClient = clock !== null;
  const now = clock ?? 0;
  const presets = useMemo(() => (clock === null ? [] : deadlinePresets(new Date(clock))), [clock]);
  const matchesPreset = value !== null && presets.some((p) => p.iso === value);
  const [customOpen, setCustomOpen] = useState(false);
  const custom = customOpen || (isClient && value !== null && !matchesPreset);
  const elapsed = isClient && value !== null && isPast(value, new Date(now));
  const past = elapsed && value !== committed;

  const chip = (selected: boolean) =>
    cn(
      "h-10 rounded-full border px-4 t-regular transition-colors duration-300",
      selected ? "border-fg bg-inverse-bg text-inverse-fg" : "border-fg/25 hover:border-fg",
    );

  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Sign-ups close">
        <button
          type="button"
          aria-pressed={value === null && !custom}
          className={chip(value === null && !custom)}
          onClick={() => {
            setCustomOpen(false);
            onChange(null);
          }}
        >
          No deadline
        </button>
        {presets.map((preset) => (
          <button
            key={preset.iso}
            type="button"
            aria-pressed={value === preset.iso && !customOpen}
            className={chip(value === preset.iso && !customOpen)}
            onClick={() => {
              setCustomOpen(false);
              onChange(preset.iso);
            }}
          >
            {preset.label}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={custom}
          className={chip(custom)}
          onClick={() => setCustomOpen(true)}
        >
          Pick a time…
        </button>
      </div>

      <AnimatePresence initial={false}>
        {custom ? (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <label className="mt-4 block max-w-xs">
              <span className="sr-only">Close sign-ups at</span>
              <input
                type="datetime-local"
                value={value ? toLocalInput(value) : ""}
                min={isClient ? toLocalInput(now) : undefined}
                onChange={(e) => onChange(fromLocalInput(e.target.value))}
                aria-invalid={past || Boolean(error) || undefined}
                className={cn(
                  "w-full border-0 border-b bg-transparent py-2 t-large tabular outline-none transition-colors",
                  "border-fg/30 focus:border-fg [color-scheme:inherit]",
                  (past || error) && "border-red focus:border-red",
                )}
              />
            </label>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <p className={cn("mt-3 t-small", past || error ? "text-red" : "text-muted")} aria-live="polite">
        {error
          ? error
          : !isClient
            ? " "
            : value === null
              ? noDeadline
              : past
                ? "That time has passed. Pick one in the future."
                : elapsed
                  ? `Sign-ups closed ${formatDeadline(value, new Date(now))}. Pick a new time to reopen them.`
                  : `Sign-ups close ${formatDeadline(value, new Date(now))} (${formatCountdown(value, now)}).`}
      </p>
    </div>
  );
}
