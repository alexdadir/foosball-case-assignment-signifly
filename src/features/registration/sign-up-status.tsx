"use client";

import type { SignUpState, Team } from "@/domain";
import { cn } from "@/ui/cn";
import { useClientNow } from "@/ui/use-is-client";
import { formatCountdown, formatDeadline } from "./deadline";

/** "● Sign-ups open" with the pulsing dot; grey once closed, yellow when every spot is taken. */
export function SignUpBadge({ state, className }: { state: SignUpState; className?: string }) {
  const [label, color] = state.open
    ? ["Sign-ups open", "bg-dot-green"]
    : state.reason === "full"
      ? ["Every spot taken", "bg-dot-yellow"]
      : ["Sign-ups closed", "bg-fg/35"];
  return (
    <span className={cn("inline-flex items-center gap-2", className)}>
      <span className="relative inline-flex size-2">
        {state.open ? (
          <span className={cn("absolute inset-0 rounded-full motion-safe:animate-halo-pulse", color)} />
        ) : null}
        <span className={cn("relative inline-flex size-2 rounded-full", color)} />
      </span>
      {label}
    </span>
  );
}

/**
 * One segment per spot, filled in each team's colour as it signs up — the
 * fastest way to read "how full is it?" from across the room.
 */
export function CapacityMeter({
  teams,
  maxTeams,
  className,
}: {
  teams: Array<Pick<Team, "id" | "color" | "name">>;
  maxTeams: number;
  className?: string;
}) {
  return (
    <div
      role="img"
      aria-label={`${teams.length} of ${maxTeams} spots taken`}
      className={cn("flex gap-1", className)}
    >
      {Array.from({ length: maxTeams }, (_, i) => {
        const team = teams[i];
        return (
          <span
            key={team?.id ?? `open-${i}`}
            title={team?.name}
            className={cn(
              "h-1.5 flex-1 rounded-full transition-colors duration-700",
              team ? "" : "bg-fg/12 dark:bg-fg/20",
            )}
            style={team ? { backgroundColor: `var(--color-team-${team.color})` } : undefined}
          />
        );
      })}
    </div>
  );
}

/**
 * A deadline in the viewer's own time zone ("Fri 4 Dec, 16:00") and/or how
 * far away it is ("in 3 days"). Rendered after hydration only: the server
 * doesn't know the viewer's time zone, and a wrong guess would stick.
 */
export function DeadlineText({
  iso,
  show = "absolute",
  className,
}: {
  iso: string;
  show?: "absolute" | "countdown";
  className?: string;
}) {
  const now = useClientNow(show === "countdown" ? 15_000 : 60_000);
  if (now === null) {
    return (
      <span className={cn("invisible", className)} aria-hidden="true">
        {show === "countdown" ? "in 0 days" : "Mon 0 Jan, 00:00"}
      </span>
    );
  }
  return (
    <time dateTime={iso} className={className}>
      {show === "countdown" ? formatCountdown(iso, now) : formatDeadline(iso, new Date(now))}
    </time>
  );
}
