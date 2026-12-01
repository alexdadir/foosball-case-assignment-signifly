import type { Team } from "@/domain";
import { cn } from "./cn";

const sizes = {
  xs: "size-5 text-[0.5rem]",
  sm: "size-7 text-[0.625rem]",
  md: "size-9 text-[0.75rem]",
  lg: "size-12 text-[0.95rem]",
  xl: "size-20 text-[1.6rem]",
  /** The podium: big enough to read from across the room. */
  "2xl": "size-24 text-[1.9rem]",
  "3xl": "size-32 text-[2.6rem]",
} as const;

/**
 * Team identity tile: colour + letters. Colour is never the only cue — the
 * letters are always there — so it holds up for colour-blind viewers too.
 */
export function Monogram({
  team,
  size = "md",
  className,
}: {
  team: Pick<Team, "shortName" | "color" | "name">;
  size?: keyof typeof sizes;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      title={team.name}
      className={cn(
        "inline-flex shrink-0 select-none items-center justify-center rounded-xs leading-none tracking-[0.02em] text-black",
        sizes[size],
        className,
      )}
      style={{ backgroundColor: `var(--color-team-${team.color})` }}
    >
      {team.shortName}
    </span>
  );
}
