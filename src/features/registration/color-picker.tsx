"use client";

import { useRef, type KeyboardEvent } from "react";
import { TEAM_COLORS, type TeamColor } from "@/domain";
import { cn } from "@/ui/cn";
import { Check } from "@/ui/icons";

const LABELS: Record<TeamColor, string> = {
  green: "Signal green",
  yellow: "Yellow",
  orange: "Orange",
  coral: "Coral",
  pink: "Pink",
  lavender: "Lavender",
  sky: "Sky",
  mint: "Mint",
};

/**
 * The eight team tones as a radio group. Colours other teams already have
 * are shown but crossed out, with who has them, so the choice is obvious.
 */
export function ColorPicker({
  value,
  onChange,
  takenBy,
  label = "Team colour",
}: {
  value: TeamColor;
  onChange: (color: TeamColor) => void;
  /** Colour → the team that already has it. */
  takenBy: Map<TeamColor, string>;
  label?: string;
}) {
  const refs = useRef(new Map<TeamColor, HTMLButtonElement>());
  const free = TEAM_COLORS.filter((c) => !takenBy.has(c) || c === value);

  function onKeyDown(event: KeyboardEvent) {
    const delta = event.key === "ArrowRight" || event.key === "ArrowDown" ? 1 : event.key === "ArrowLeft" || event.key === "ArrowUp" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = free[(free.indexOf(value) + delta + free.length) % free.length];
    onChange(next);
    refs.current.get(next)?.focus();
  }

  return (
    <div role="radiogroup" aria-label={label} onKeyDown={onKeyDown} className="flex flex-wrap gap-2.5">
      {TEAM_COLORS.map((color) => {
        const selected = color === value;
        const owner = selected ? undefined : takenBy.get(color);
        return (
          <button
            key={color}
            ref={(el) => {
              if (el) refs.current.set(color, el);
            }}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={owner ? `${LABELS[color]}, taken by ${owner}` : LABELS[color]}
            title={owner ? `Taken by ${owner}` : LABELS[color]}
            tabIndex={selected ? 0 : -1}
            disabled={Boolean(owner)}
            onClick={() => onChange(color)}
            className={cn(
              "relative inline-flex size-10 items-center justify-center rounded-xs text-black transition-[transform,box-shadow] duration-200",
              "active:scale-90 disabled:cursor-not-allowed",
              selected ? "scale-105 ring-2 ring-fg ring-offset-2 ring-offset-bg" : "hover:scale-105",
              owner && "opacity-30 hover:scale-100",
            )}
            style={{ backgroundColor: `var(--color-team-${color})` }}
          >
            {selected ? <Check size={18} strokeWidth={2} /> : null}
            {owner ? (
              <span aria-hidden="true" className="absolute inset-x-1.5 top-1/2 h-px -rotate-45 bg-black" />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
