"use client";

import { NumberRoll } from "@/ui/number-roll";
import { Minus, Plus } from "@/ui/icons";

/**
 * How many can join: − 8 + with the number rolling as it changes. Counts
 * teams, or players for a random draw (in steps of two, a team at a time).
 */
export function SpotsStepper({
  value,
  min,
  max,
  onChange,
  label = "Spots",
  step = 1,
  unit = "teams",
}: {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  label?: string;
  step?: number;
  unit?: "teams" | "players";
}) {
  const button =
    "inline-flex size-10 items-center justify-center rounded-full border border-fg/25 transition-colors duration-300 hover:border-fg disabled:pointer-events-none disabled:opacity-30";
  const each = step === 1 ? "One spot" : `${step} spots`;
  return (
    <div role="group" aria-label={label} className="flex items-center gap-4">
      <button
        type="button"
        className={button}
        onClick={() => onChange(Math.max(min, value - step))}
        disabled={value <= min}
        aria-label={`${each} fewer`}
      >
        <Minus />
      </button>
      <span className="min-w-[2ch] text-center t-xl tabular" aria-live="polite">
        <NumberRoll value={value} />
        <span className="sr-only"> {unit}</span>
      </span>
      <button
        type="button"
        className={button}
        onClick={() => onChange(Math.min(max, value + step))}
        disabled={value >= max}
        aria-label={`${each} more`}
      >
        <Plus />
      </button>
    </div>
  );
}
