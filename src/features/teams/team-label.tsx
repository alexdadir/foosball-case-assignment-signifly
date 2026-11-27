import { membersLabel, type Team } from "@/domain";
import { cn } from "@/ui/cn";
import { Monogram } from "@/ui/monogram";

/** Monogram + name + members: the one way a team is identified everywhere. */
export function TeamLabel({
  team,
  size = "md",
  showMembers = true,
  reverse = false,
  dim = false,
  className,
  nameClassName,
  suffix,
}: {
  team: Team;
  size?: "xs" | "sm" | "md" | "lg";
  showMembers?: boolean;
  reverse?: boolean;
  dim?: boolean;
  className?: string;
  nameClassName?: string;
  /** A small label after the name, e.g. "You". */
  suffix?: string;
}) {
  return (
    <span className={cn("flex min-w-0 items-center gap-3", reverse && "flex-row-reverse text-right", className)}>
      <Monogram team={team} size={size} />
      <span className="min-w-0">
        {suffix ? (
          <span className="flex min-w-0 items-baseline gap-2">
            <span className={cn("block truncate", dim && "text-muted", nameClassName)}>{team.name}</span>
            <span className="shrink-0 t-small text-muted">{suffix}</span>
          </span>
        ) : (
          <span className={cn("block truncate", dim && "text-muted", nameClassName)}>{team.name}</span>
        )}
        {/* Skipped when it would just repeat the name (a team called "Alex & Signe"). */}
        {showMembers && membersLabel(team) !== team.name ? (
          <span className="block truncate t-small text-muted">{membersLabel(team)}</span>
        ) : null}
      </span>
    </span>
  );
}
