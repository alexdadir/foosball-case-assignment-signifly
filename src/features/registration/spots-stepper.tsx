"use client";

import { NumberRoll } from "@/ui/number-roll";
import { Minus, Plus } from "@/ui/icons";

/** How many teams can join: − 8 + with the number rolling as it changes. */
export function SpotsStepper({
  value,
  min,
  max,
  onChange,
  label = "Spots",
}: {
  value: number;
  min: number;
  max: number;
  onChange: (value: number) => void;
  label?: string;
}) {
  const button =
    "inline-flex size-10 items-center justify-center rounded-full border border-fg/25 transition-colors duration-300 hover:border-fg disabled:pointer-events-none disabled:opacity-30";
  return (
    <div role="group" aria-label={label} className="flex items-center gap-4">
      <button
        type="button"
        className={button}
        onClick={() => onChange(value - 1)}
        disabled={value <= min}
        aria-label="One spot fewer"
      >
        <Minus />
      </button>
      <span className="min-w-[2ch] text-center t-xl tabular" aria-live="polite">
        <NumberRoll value={value} />
        <span className="sr-only"> teams</span>
      </span>
      <button
        type="button"
        className={button}
        onClick={() => onChange(value + 1)}
        disabled={value >= max}
        aria-label="One spot more"
      >
        <Plus />
      </button>
    </div>
  );
}
