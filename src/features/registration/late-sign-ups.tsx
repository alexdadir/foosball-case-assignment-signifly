"use client";

import { useState } from "react";
import { useSignUpMutations } from "@/client/hooks/use-registration";
import { MAX_TEAMS, signUpState, type Team, type Tournament } from "@/domain";
import { Button } from "@/ui/button";
import { Check, Copy, Plus } from "@/ui/icons";
import { useNow } from "@/ui/relative-time";
import { Sheet } from "@/ui/sheet";
import { useCopy, useJoinUrl } from "./share";
import { DeadlineText, SignUpBadge } from "./sign-up-status";
import { TeamEntryForm } from "./team-entry-form";

/**
 * Sign-ups while the tournament is played, for the scorekeeper: who can
 * still join, one tap to open or close, and adding a team by hand. A new
 * team plays everyone; its matches are woven into the queue and no result
 * changes, so this never needs a confirmation step.
 */
export function LateSignUpsPanel({
  tournament,
  teams,
}: {
  tournament: Pick<Tournament, "slug" | "name" | "status" | "registration" | "format">;
  teams: Team[];
}) {
  const { register, settings } = useSignUpMutations(tournament.slug);
  const now = useNow(15_000, tournament.registration?.closesAt);
  const url = useJoinUrl(tournament.slug);
  const { copied, copy } = useCopy<"link">();
  const [adding, setAdding] = useState(false);

  const state = signUpState(tournament, teams.length, new Date(now));
  const registration = tournament.registration;
  const atLimit = teams.length >= MAX_TEAMS;
  const adds = teams.length * tournament.format.legs;

  const title = state.open
    ? `${state.spotsLeft} ${state.spotsLeft === 1 ? "spot" : "spots"} left for latecomers`
    : state.reason === "full"
      ? "Every spot is taken"
      : state.reason === "closed"
        ? "Only you can add teams"
        : "Sign-ups are closed";

  return (
    <section aria-labelledby="late-sign-ups-title">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 t-small text-muted">
        <SignUpBadge state={state} className="text-fg" />
        {state.open && state.closesAt ? (
          <span>
            Closes <DeadlineText iso={state.closesAt} />
          </span>
        ) : null}
      </div>
      <h2 id="late-sign-ups-title" className="mt-3 t-xl">
        {title}
      </h2>
      <p className="mt-2 max-w-[52ch] t-regular text-muted">
        {atLimit
          ? `${MAX_TEAMS} teams is as many as the grid fits.`
          : `Teams can join while you play. A new team plays everyone: ${adds} ${adds === 1 ? "match" : "matches"}, woven into the queue. No result changes.`}
      </p>

      <div className="mt-5 flex flex-wrap items-center gap-2">
        <Button size="sm" variant="outline" onClick={() => setAdding(true)} disabled={atLimit}>
          <Plus /> Add a team
        </Button>
        {state.open ? (
          <>
            <Button size="sm" variant="outline" onClick={() => copy(url, "link")}>
              {copied === "link" ? <Check /> : <Copy />}
              {copied === "link" ? "Copied" : "Copy sign-up link"}
            </Button>
            <Button
              size="sm"
              variant="ghost"
              className="text-muted hover:text-fg"
              disabled={settings.isPending}
              onClick={() => settings.mutate({ closesAt: new Date().toISOString(), maxTeams: registration!.maxTeams })}
            >
              Close sign-ups
            </Button>
          </>
        ) : state.reason === "full" && registration && !atLimit ? (
          <Button
            size="sm"
            variant="ghost"
            disabled={settings.isPending}
            onClick={() => settings.mutate({ closesAt: registration.closesAt, maxTeams: registration.maxTeams + 1 })}
          >
            Add a spot
          </Button>
        ) : !atLimit && state.reason !== "full" ? (
          <Button
            size="sm"
            variant="ghost"
            disabled={settings.isPending}
            onClick={() =>
              settings.mutate({
                closesAt: null,
                maxTeams: Math.max(registration?.maxTeams ?? MAX_TEAMS, teams.length + 1),
              })
            }
          >
            Open sign-ups
          </Button>
        ) : null}
      </div>

      <Sheet
        open={adding}
        onOpenChange={(o) => !o && setAdding(false)}
        kicker={tournament.name}
        title="Add a team"
      >
        {adding ? (
          <TeamEntryForm
            variant="scorekeeper"
            others={teams}
            submitLabel="Add team"
            pendingLabel="Adding…"
            pending={register.isPending}
            error={register.error}
            onCancel={() => setAdding(false)}
            footnote={`Logged as added by the scorekeeper. Adds ${adds} ${adds === 1 ? "match" : "matches"} to the queue.`}
            onSubmit={(entry) =>
              register.mutate({ ...entry, byScorekeeper: true }, { onSuccess: () => setAdding(false) })
            }
          />
        ) : null}
      </Sheet>
    </section>
  );
}
