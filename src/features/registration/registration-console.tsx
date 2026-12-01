"use client";

import { useState, type ReactNode } from "react";
import { useDeleteTournament, useSession, useStatusMutation } from "@/client/hooks/use-admin";
import { useSignUpMutations } from "@/client/hooks/use-registration";
import { useTournament } from "@/client/hooks/use-tournament";
import type { SessionInfo } from "@/contracts";
import {
  DEFAULT_REGISTRATION,
  isPast,
  matchCount,
  MAX_TEAMS,
  MIN_TEAMS,
  PLAYERS_PER_TEAM,
  signUpState,
  type Registration,
  type SignUpState,
  type Team,
  type TournamentSnapshot,
} from "@/domain";
import { Button, ButtonLink } from "@/ui/button";
import { ArrowLeft, ArrowRight, ChevronDown, Lock, Pencil, Plus, Screen, Trash } from "@/ui/icons";
import { useNow } from "@/ui/relative-time";
import { Sheet } from "@/ui/sheet";
import { DeleteTournamentSheet } from "../admin/delete-tournament-sheet";
import { UnlockForm } from "../admin/unlock-form";
import { TournamentDeletedView } from "../tournament/tournament-deleted-view";
import { TournamentSwitcher } from "../tournaments/tournament-switcher";
import { DeadlinePicker } from "./deadline-picker";
import { InvitePanel } from "./invite-panel";
import { Roster } from "./roster";
import { CapacityMeter, DeadlineText, SignUpBadge } from "./sign-up-status";
import { SpotsStepper } from "./spots-stepper";
import { StartSheet } from "./start-sheet";
import { TeamEntryForm } from "./team-entry-form";

type SheetState =
  | { kind: "add" }
  | { kind: "edit"; team: Team }
  | { kind: "remove"; team: Team }
  | { kind: "start" }
  | { kind: "delete" }
  | null;

/**
 * The scorekeeper's side of sign-ups: get the link out, watch teams arrive,
 * add or fix a team by hand, set the deadline and spots, and start the
 * tournament when everyone's in.
 */
export function RegistrationConsole({
  initialSnapshot,
  initialSession,
  showDemoHint,
}: {
  initialSnapshot: TournamentSnapshot;
  initialSession: SessionInfo;
  showDemoHint: boolean;
}) {
  const slug = initialSnapshot.tournament.slug;
  const { snapshot, isDeleted } = useTournament(slug, initialSnapshot);
  const session = useSession(slug, initialSession);
  const { register, update, withdraw, settings } = useSignUpMutations(slug);
  const status = useStatusMutation(slug);
  const removeTournament = useDeleteTournament(slug);
  const now = useNow(15_000, snapshot.tournament.registration?.closesAt);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);

  if (isDeleted && !removeTournament.isSuccess) return <TournamentDeletedView />;

  const { tournament, teams } = snapshot;
  if (!session.isAdmin) {
    return (
      <UnlockForm slug={slug} name={tournament.name} unlock={session.unlock} showDemoHint={showDemoHint} signUps />
    );
  }

  const registration = tournament.registration ?? DEFAULT_REGISTRATION;
  const state = signUpState(tournament, teams.length, new Date(now));
  const spotsLeft = Math.max(0, registration.maxTeams - teams.length);
  const full = teams.length >= registration.maxTeams;
  const close = () => setSheet(null);

  return (
    <>
      <ConsoleHeader
        slug={slug}
        name={tournament.name}
        state={state}
        count={`${teams.length} of ${registration.maxTeams} teams`}
        closesAt={registration.closesAt}
        onSwitch={() => setSwitcherOpen(true)}
        onLock={() => session.lock.mutate()}
        meter={<CapacityMeter teams={[...teams].sort((a, b) => a.seed - b.seed)} maxTeams={registration.maxTeams} />}
      />

      <div className="container-site pb-28">
        <div className="grid-site items-start gap-y-16">
          <div className="col-span-12 space-y-16 lg:col-span-7">
            <InvitePanel
              slug={slug}
              name={tournament.name}
              closesAt={registration.closesAt}
              spotsLeft={spotsLeft}
              state={state}
            />

            <section aria-labelledby="teams-title">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="kicker mb-2">Teams</p>
                  <h2 id="teams-title" className="t-xl">
                    {teams.length === 0
                      ? "No teams yet"
                      : full
                        ? `All ${registration.maxTeams} spots taken`
                        : `${teams.length} in, ${spotsLeft} ${spotsLeft === 1 ? "spot" : "spots"} open`}
                  </h2>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSheet({ kind: "add" })}
                  disabled={teams.length >= MAX_TEAMS}
                  title={teams.length >= MAX_TEAMS ? `${MAX_TEAMS} teams is as many as the grid fits.` : undefined}
                >
                  <Plus /> Add a team
                </Button>
              </div>
              {teams.length === 0 ? (
                <p className="mb-2 max-w-[48ch] t-regular text-muted">
                  Share the link above: teams show up here the moment they sign up. You can also add teams yourself.
                </p>
              ) : null}
              <Roster
                teams={teams}
                maxTeams={registration.maxTeams}
                actions={(team) => (
                  <>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={`Edit ${team.name}`}
                      title="Edit"
                      onClick={() => setSheet({ kind: "edit", team })}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="text-muted hover:text-red"
                      aria-label={`Remove ${team.name}`}
                      title="Remove"
                      onClick={() => setSheet({ kind: "remove", team })}
                    >
                      <Trash />
                    </Button>
                  </>
                )}
              />
            </section>
          </div>

          <aside className="col-span-12 space-y-12 lg:col-span-4 lg:col-start-9">
            <StartPanel snapshot={snapshot} onStart={() => setSheet({ kind: "start" })} />
            <SettingsPanel
              key={`${registration.closesAt}-${registration.maxTeams}`}
              registration={registration}
              entrants={teams.length}
              state={state}
              pending={settings.isPending}
              onSave={(next) => settings.mutate(next)}
            />
            <DeleteSection onDelete={() => setSheet({ kind: "delete" })} />
          </aside>
        </div>
      </div>

      <Sheet
        open={sheet?.kind === "add" || sheet?.kind === "edit"}
        onOpenChange={(o) => !o && close()}
        kicker={tournament.name}
        title={sheet?.kind === "edit" ? `Edit ${sheet.team.name}` : "Add a team"}
      >
        {sheet?.kind === "add" ? (
          <TeamEntryForm
            variant="scorekeeper"
            others={teams}
            submitLabel="Add team"
            pendingLabel="Adding…"
            pending={register.isPending}
            error={register.error}
            onCancel={close}
            footnote={
              full
                ? "Logged as added by the scorekeeper. Every spot is taken, so this adds one."
                : "Logged as added by the scorekeeper. You can add teams after the deadline too."
            }
            onSubmit={(entry) => register.mutate({ ...entry, byScorekeeper: true }, { onSuccess: close })}
          />
        ) : sheet?.kind === "edit" ? (
          <TeamEntryForm
            key={sheet.team.id}
            variant="scorekeeper"
            initial={sheet.team}
            others={teams.filter((t) => t.id !== sheet.team.id)}
            submitLabel="Save changes"
            pendingLabel="Saving…"
            pending={update.isPending}
            error={update.error}
            onCancel={close}
            onSubmit={(entry) => update.mutate({ teamId: sheet.team.id, ...entry }, { onSuccess: close })}
          />
        ) : null}
      </Sheet>

      <Sheet
        open={sheet?.kind === "remove"}
        onOpenChange={(o) => !o && close()}
        kicker={tournament.name}
        title={sheet?.kind === "remove" ? `Remove ${sheet.team.name}?` : "Remove team?"}
      >
        {sheet?.kind === "remove" ? (
          <div className="space-y-6">
            <p className="t-medium">
              {sheet.team.members.join(" & ")} come off the list and the spot opens up again. The removal is recorded
              in the history.
            </p>
            <div className="flex gap-3">
              <Button
                size="lg"
                variant="danger"
                className="flex-1"
                disabled={withdraw.isPending}
                onClick={() => withdraw.mutate({ teamId: sheet.team.id }, { onSuccess: close })}
              >
                {withdraw.isPending ? "Removing…" : "Remove team"}
              </Button>
              <Button size="lg" variant="outline" onClick={close}>
                Keep
              </Button>
            </div>
          </div>
        ) : null}
      </Sheet>

      <StartSheet
        open={sheet?.kind === "start"}
        snapshot={snapshot}
        state={state}
        pending={status.isPending}
        onClose={close}
        onConfirm={() =>
          status.mutate({ status: "active", expectedVersion: tournament.version }, { onSettled: close })
        }
      />
      <DeleteTournamentSheet
        open={sheet?.kind === "delete"}
        snapshot={snapshot}
        pending={removeTournament.isPending}
        onClose={close}
        onConfirm={(payload) => removeTournament.mutate(payload)}
      />
      <TournamentSwitcher open={switcherOpen} currentSlug={slug} onClose={() => setSwitcherOpen(false)} />
    </>
  );
}

/** The scorekeeper console's top: where sign-ups stand, the tournament switcher, and the way out. */
export function ConsoleHeader({
  slug,
  name,
  state,
  count,
  closesAt,
  meter,
  onSwitch,
  onLock,
}: {
  slug: string;
  name: string;
  state: SignUpState;
  /** "5 of 8 teams", "7 of 16 players". */
  count: string;
  closesAt: string | null;
  meter: ReactNode;
  onSwitch: () => void;
  onLock: () => void;
}) {
  return (
    <header className="container-site pt-4 pb-6 md:pt-9 md:pb-10">
      <div className="mb-2.5 flex flex-wrap items-center gap-x-4 gap-y-2 t-small text-muted">
        <SignUpBadge state={state} className="text-fg" />
        <span className="tabular">{count}</span>
        {closesAt && state.open ? (
          <span className="max-md:hidden">
            Closes <DeadlineText iso={closesAt} />
          </span>
        ) : null}
        <span className="rounded-full bg-signal-green px-2.5 py-0.5 text-black">Scorekeeper mode</span>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <button
          type="button"
          onClick={onSwitch}
          className="group -ml-1 flex min-w-0 items-center gap-2 rounded-xs px-1 text-left"
          aria-label={`${name} — switch tournament`}
        >
          <h1 className="min-w-0 truncate t-h3">{name}</h1>
          <ChevronDown
            size={28}
            className="shrink-0 text-muted transition-transform duration-300 group-hover:translate-y-0.5 group-hover:text-fg"
          />
        </button>
        <div className="flex flex-wrap items-center gap-2">
          <ButtonLink href={`/t/${slug}/screen`} variant="outline" size="sm" className="max-sm:hidden">
            <Screen /> Screen mode
          </ButtonLink>
          <ButtonLink href={`/t/${slug}/join`} variant="ghost" size="sm" className="text-muted">
            <ArrowLeft /> Sign-up page
          </ButtonLink>
          <Button variant="ghost" size="sm" onClick={onLock} aria-label="Lock scorekeeper mode">
            <Lock /> Lock
          </Button>
        </div>
      </div>
      <div className="mt-5">{meter}</div>
    </header>
  );
}

export function DeleteSection({ onDelete }: { onDelete: () => void }) {
  return (
    <section className="hairline pt-6" aria-labelledby="delete-tournament-title">
      <h2 id="delete-tournament-title" className="kicker mb-3">
        Delete tournament
      </h2>
      <p className="t-small text-muted">No longer needed? Permanently delete this tournament and all sign-ups.</p>
      <Button variant="outline" size="sm" className="mt-4 text-red" onClick={onDelete}>
        <Trash /> Delete tournament
      </Button>
    </section>
  );
}

function StartPanel({ snapshot, onStart }: { snapshot: TournamentSnapshot; onStart: () => void }) {
  const { teams, tournament } = snapshot;
  const ready = teams.length >= MIN_TEAMS;
  const matches = matchCount(teams.length, tournament.format.legs);
  return (
    <section className="rounded-xs bg-surface p-6 md:p-7" aria-labelledby="start-title">
      <p className="kicker mb-2">When everyone&apos;s in</p>
      <h2 id="start-title" className="t-xl">
        Start the tournament
      </h2>
      <p className="mt-2 t-regular text-muted">
        {ready
          ? `Draws ${matches} ${matches === 1 ? "match" : "matches"} for ${teams.length} teams. Latecomers can still join while you play.`
          : `You need at least ${MIN_TEAMS} teams. ${teams.length === 0 ? "None" : "One"} so far.`}
      </p>
      <Button size="lg" className="mt-6 w-full" disabled={!ready} onClick={onStart}>
        Start tournament <ArrowRight />
      </Button>
    </section>
  );
}

/**
 * Deadline and spots, edited as a draft and saved together, so a stray tap
 * never changes what players see. "Close now" and "Reopen" are one tap.
 * For a random draw the spots are counted in players, two at a time.
 */
export function SettingsPanel({
  registration,
  entrants,
  state,
  pending,
  onSave,
}: {
  registration: Registration;
  /** Teams in, or players on the list for a random draw. */
  entrants: number;
  state: SignUpState;
  pending: boolean;
  onSave: (registration: Registration) => void;
}) {
  const [closesAt, setClosesAt] = useState(registration.closesAt);
  const [maxTeams, setMaxTeams] = useState(registration.maxTeams);
  const players = registration.entry === "players";
  const per = players ? PLAYERS_PER_TEAM : 1;
  const minTeams = Math.max(MIN_TEAMS, Math.ceil(entrants / per));
  const unit = players ? "players" : "teams";
  const now = useNow(30_000);
  const dirty = closesAt !== registration.closesAt || maxTeams !== registration.maxTeams;
  const deadlinePast = closesAt !== null && closesAt !== registration.closesAt && isPast(closesAt, new Date(now));
  const closedByDeadline = !state.open && state.reason === "deadline";

  return (
    <section className="hairline pt-6" aria-labelledby="settings-title">
      <h2 id="settings-title" className="kicker mb-6">
        Sign-up settings
      </h2>

      <div className="space-y-9">
        <fieldset>
          <legend className="mb-3 t-medium">Sign-ups close</legend>
          <DeadlinePicker
            value={closesAt}
            onChange={setClosesAt}
            committed={registration.closesAt}
            noDeadline={players ? "Open until you draw the teams." : undefined}
          />
        </fieldset>

        <fieldset>
          <legend className="mb-3 t-medium">Spots</legend>
          <div className="flex items-center justify-between gap-4">
            <SpotsStepper
              value={maxTeams * per}
              min={minTeams * per}
              max={MAX_TEAMS * per}
              step={per}
              unit={unit}
              onChange={(value) => setMaxTeams(value / per)}
            />
            <p className="t-small text-muted">
              {maxTeams === minTeams && minTeams > MIN_TEAMS
                ? `${entrants} ${unit} are in`
                : players
                  ? `${maxTeams} teams of two · up to ${MAX_TEAMS * per}`
                  : `Up to ${MAX_TEAMS}`}
            </p>
          </div>
        </fieldset>
      </div>

      {dirty ? (
        <div className="mt-8 flex gap-2 animate-blur-fade-in">
          <Button
            onClick={() => onSave({ ...registration, closesAt, maxTeams })}
            disabled={pending || deadlinePast}
            className="flex-1"
          >
            {pending ? "Saving…" : "Save changes"}
          </Button>
          <Button
            variant="ghost"
            onClick={() => {
              setClosesAt(registration.closesAt);
              setMaxTeams(registration.maxTeams);
            }}
          >
            Undo
          </Button>
        </div>
      ) : (
        <div className="mt-8 border-t border-fg/10 pt-5">
          {closedByDeadline ? (
            <>
              <p className="t-small text-muted">
                Sign-ups closed at the deadline. {players ? "You can still add players" : "Late teams can still be added"}{" "}
                above.
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                disabled={pending}
                onClick={() => onSave({ ...registration, closesAt: null, maxTeams })}
              >
                Reopen sign-ups
              </Button>
            </>
          ) : state.open ? (
            <>
              <p className="t-small text-muted">
                {players
                  ? "Everyone in? Stop new sign-ups. You can reopen them any time before the draw."
                  : "Everyone in? Stop new sign-ups. You can reopen them any time, even mid-tournament."}
              </p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                disabled={pending}
                onClick={() => onSave({ ...registration, closesAt: new Date().toISOString(), maxTeams })}
              >
                Close sign-ups now
              </Button>
            </>
          ) : (
            <p className="t-small text-muted">Every spot is taken. Add spots to let more {unit} in.</p>
          )}
        </div>
      )}
    </section>
  );
}
