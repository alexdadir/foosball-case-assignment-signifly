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
}: {
  team: Team;
  size?: "xs" | "sm" | "md" | "lg";
  showMembers?: boolean;
  reverse?: boolean;
  dim?: boolean;
  className?: string;
  nameClassName?: string;
}) {
  return (
    <span className={cn("flex min-w-0 items-center gap-3", reverse && "flex-row-reverse text-right", className)}>
      <Monogram team={team} size={size} />
      <span className="min-w-0">
        <span className={cn("block truncate", dim && "text-muted", nameClassName)}>{team.name}</span>
        {showMembers ? <span className="block truncate t-small text-muted">{membersLabel(team)}</span> : null}
      </span>
    </span>
  );
}
