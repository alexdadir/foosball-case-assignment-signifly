"use client";

import { useState } from "react";
import type { Player } from "@/client/hooks/use-player";
import { hasDefaultName, type Team } from "@/domain";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Check } from "@/ui/icons";
import { Monogram } from "@/ui/monogram";
import { Sheet } from "@/ui/sheet";
import { TeamNameForm } from "./team-name-form";

/**
 * Pick yourself from the roster. One tap, no password — it only decides
 * whose matches you see first and prefills your name when you enter a
 * score. If your team still goes by its players' names, it offers (never
 * forces) a team name as a second step.
 */
export function WhoAreYouSheet({
  open,
  teams,
  me,
  canRename = true,
  renaming,
  onClose,
  onChoose,
  onWatch,
  onRename,
}: {
  open: boolean;
  teams: Team[];
  me: Player | null;
  canRename?: boolean;
  renaming: boolean;
  onClose: () => void;
  onChoose: (teamId: string, player: string) => void;
  onWatch: () => void;
  onRename: (team: Team, name: string, actor: string) => void;
}) {
  const [naming, setNaming] = useState<{ teamId: string; player: string } | null>(null);
  const namingTeam = naming ? teams.find((t) => t.id === naming.teamId) : undefined;

  function close() {
    setNaming(null);
    onClose();
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(o) => !o && close()}
      kicker={namingTeam ? "Optional" : "Who are you?"}
      title={namingTeam ? "Name your team?" : "Find your name"}
    >
      {namingTeam && naming ? (
        <TeamNameForm
          team={namingTeam}
          pending={renaming}
          onSave={(name) => {
            onRename(namingTeam, name, naming.player);
            close();
          }}
          onSkip={close}
          skipLabel={`Keep ${namingTeam.name}`}
        />
      ) : (
        <>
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
                            if (canRename && hasDefaultName(team)) setNaming({ teamId: team.id, player: member });
                            else close();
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
                close();
              }}
            >
              Just watching
            </Button>
          </div>
        </>
      )}
    </Sheet>
  );
}
