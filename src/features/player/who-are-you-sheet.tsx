"use client";

import type { Player } from "@/client/hooks/use-player";
import type { Team } from "@/domain";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Check } from "@/ui/icons";
import { Monogram } from "@/ui/monogram";
import { Sheet } from "@/ui/sheet";

/**
 * Pick yourself from the roster. One tap, no password — it only decides
 * whose matches you see first and which team your reports are for.
 */
export function WhoAreYouSheet({
  open,
  teams,
  me,
  onClose,
  onChoose,
  onWatch,
}: {
  open: boolean;
  teams: Team[];
  me: Player | null;
  onClose: () => void;
  onChoose: (teamId: string, player: string) => void;
  onWatch: () => void;
}) {
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} kicker="Who are you?" title="Find your name">
      <ul>
        {teams.map((team) => (
          <li key={team.id} className="hairline hairline-soft flex items-start gap-4 py-4">
            <Monogram team={team} size="md" className="mt-1" />
            <div className="min-w-0 flex-1">
              <p className="t-small text-muted">{team.name}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                {team.members.map((member) => {
                  const selected = me?.team.id === team.id && me.name === member;
                  return (
                    <button
                      key={member}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        onChoose(team.id, member);
                        onClose();
                      }}
                      className={cn(
                        "inline-flex h-10 items-center gap-2 rounded-full px-4 t-regular transition-[background-color,color,transform] duration-200 active:scale-[0.98]",
                        selected ? "bg-inverse-bg text-inverse-fg" : "bg-surface hover:bg-surface-2",
                      )}
                    >
                      {selected ? <Check /> : null}
                      {member}
                    </button>
                  );
                })}
              </div>
            </div>
          </li>
        ))}
      </ul>
      <div className="hairline hairline-soft mt-2 flex items-center justify-between gap-4 pt-6">
        <p className="t-small text-muted">Not playing? You can still follow every match.</p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            onWatch();
            onClose();
          }}
        >
          Just watching
        </Button>
      </div>
    </Sheet>
  );
}
