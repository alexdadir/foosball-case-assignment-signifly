"use client";

import { useState, type FormEvent } from "react";
import { defaultTeamName, hasDefaultName, type Team } from "@/domain";
import { Button } from "@/ui/button";
import { Field, Input } from "@/ui/field";
import { Sheet } from "@/ui/sheet";

/**
 * Optional team name. Teams start out as their players ("Alex & Signe");
 * picking a name is a nice-to-have, never a step you have to get through.
 */
export function TeamNameForm({
  team,
  pending,
  onSave,
  onSkip,
  skipLabel,
}: {
  team: Team;
  pending: boolean;
  /** An empty name means "go back to our names". */
  onSave: (name: string) => void;
  onSkip: () => void;
  skipLabel: string;
}) {
  const isDefault = hasDefaultName(team);
  const [name, setName] = useState(isDefault ? "" : team.name);
  const trimmed = name.trim();
  const unchanged = trimmed === team.name || (isDefault && !trimmed);

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!unchanged && trimmed) onSave(trimmed);
  }

  return (
    <form onSubmit={submit}>
      <p className="mb-8 t-regular text-muted">
        {isDefault ? (
          <>
            Right now you&apos;re <span className="text-fg">{team.name}</span>. Pick a team name if you like. It shows on
            every screen, and you can change it any time.
          </>
        ) : (
          <>
            You&apos;re <span className="text-fg">{team.name}</span>. Rename it, or go back to your players&apos; names.
          </>
        )}
      </p>
      <Field label="Team name" hint="Signed with your name in the history.">
        <Input
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Pixel Pushers"
          maxLength={40}
          autoFocus
        />
      </Field>
      <Button type="submit" size="lg" className="mt-8 w-full" disabled={unchanged || !trimmed || pending}>
        {pending ? "Saving…" : "Save team name"}
      </Button>
      {!isDefault ? (
        <Button variant="outline" size="lg" className="mt-3 w-full" onClick={() => onSave("")} disabled={pending}>
          Use {defaultTeamName(team.members)} instead
        </Button>
      ) : null}
      <Button variant="ghost" size="lg" className="mt-3 w-full" onClick={onSkip}>
        {skipLabel}
      </Button>
    </form>
  );
}

/** The same form on its own, for renaming later from the dashboard. */
export function TeamNameSheet({
  team,
  pending,
  onClose,
  onSave,
}: {
  team: Team | null;
  pending: boolean;
  onClose: () => void;
  onSave: (name: string) => void;
}) {
  return (
    <Sheet
      open={Boolean(team)}
      onOpenChange={(open) => !open && onClose()}
      kicker="Optional"
      title={team && hasDefaultName(team) ? "Name your team" : "Rename your team"}
    >
      {team ? (
        <TeamNameForm key={team.id} team={team} pending={pending} onSave={onSave} onSkip={onClose} skipLabel="Cancel" />
      ) : null}
    </Sheet>
  );
}
