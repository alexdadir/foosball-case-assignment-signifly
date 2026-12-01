"use client";

import { useState } from "react";
import { useDeleteTournament, useDrawTeams, useSession } from "@/client/hooks/use-admin";
import { useSignUpMutations } from "@/client/hooks/use-registration";
import { useTournament } from "@/client/hooks/use-tournament";
import { MAX_PLAYERS, type SessionInfo } from "@/contracts";
import {
  DEFAULT_REGISTRATION,
  drawnTeamCount,
  matchCount,
  MIN_DRAW_PLAYERS,
  signUpCapacity,
  signUpState,
  type TournamentSnapshot,
} from "@/domain";
import { Button } from "@/ui/button";
import { Plus, Shuffle, Trash } from "@/ui/icons";
import { useNow } from "@/ui/relative-time";
import { Sheet } from "@/ui/sheet";
import { useToast } from "@/ui/toast";
import { DeleteTournamentSheet } from "../admin/delete-tournament-sheet";
import { UnlockForm } from "../admin/unlock-form";
import { InvitePanel } from "../registration/invite-panel";
import { ConsoleHeader, DeleteSection, SettingsPanel } from "../registration/registration-console";
import { TournamentDeletedView } from "../tournament/tournament-deleted-view";
import { TournamentSwitcher } from "../tournaments/tournament-switcher";
import { DrawSheet } from "./draw-sheet";
import { NamesInput } from "./names-input";
import { PlayerMeter, PlayerRoster } from "./player-roster";

type SheetState = { kind: "add" } | { kind: "draw" } | { kind: "delete" } | null;

/**
 * The scorekeeper's side of a random draw: get the link out, watch the names
 * come in (or type them in), and draw the teams when everyone's here. The
 * draw is the start button.
 */
export function DrawConsole({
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
  const { join, leave, settings } = useSignUpMutations(slug);
  const draw = useDrawTeams(slug);
  const removeTournament = useDeleteTournament(slug);
  const toast = useToast();
  const now = useNow(15_000, snapshot.tournament.registration?.closesAt);
  const [sheet, setSheet] = useState<SheetState>(null);
  const [switcherOpen, setSwitcherOpen] = useState(false);

  if (isDeleted && !removeTournament.isSuccess) return <TournamentDeletedView />;

  const { tournament, players } = snapshot;
  if (!session.isAdmin) {
    return (
      <UnlockForm slug={slug} name={tournament.name} unlock={session.unlock} showDemoHint={showDemoHint} signUps />
    );
  }

  const registration = tournament.registration ?? { ...DEFAULT_REGISTRATION, entry: "players" as const };
  const capacity = signUpCapacity(registration);
  const state = signUpState(tournament, players.length, new Date(now));
  const spotsLeft = Math.max(0, capacity - players.length);
  const close = () => setSheet(null);

  return (
    <>
      <ConsoleHeader
        slug={slug}
        name={tournament.name}
        state={state}
        count={`${players.length} of ${capacity} players · random teams`}
        closesAt={registration.closesAt}
        onSwitch={() => setSwitcherOpen(true)}
        onLock={() => session.lock.mutate()}
        meter={<PlayerMeter count={players.length} capacity={capacity} />}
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
              entry="players"
            />

            <section aria-labelledby="players-title">
              <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="kicker mb-2">Players</p>
                  <h2 id="players-title" className="t-xl">
                    {players.length === 0
                      ? "Nobody on the list yet"
                      : spotsLeft === 0
                        ? `All ${capacity} spots taken`
                        : `${players.length} in, ${spotsLeft} ${spotsLeft === 1 ? "spot" : "spots"} open`}
                  </h2>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    join.reset();
                    setSheet({ kind: "add" });
                  }}
                  disabled={players.length >= MAX_PLAYERS}
                  title={players.length >= MAX_PLAYERS ? `${MAX_PLAYERS} players is as many as a draw takes.` : undefined}
                >
                  <Plus /> Add players
                </Button>
              </div>
              {players.length === 0 ? (
                <p className="mb-2 max-w-[48ch] t-regular text-muted">
                  Share the link above: names show up here the moment people sign up. Or add them yourself: paste a
                  whole list at once.
                </p>
              ) : null}
              <PlayerRoster
                players={players}
                capacity={capacity}
                actions={(player) => (
                  <Button
                    variant="ghost"
                    size="icon"
                    className="text-muted hover:text-red"
                    aria-label={`Take ${player.name} off the list`}
                    title="Take off the list"
                    disabled={leave.isPending && leave.variables?.playerId === player.id}
                    onClick={() =>
                      leave.mutate(
                        { playerId: player.id },
                        {
                          onSuccess: () =>
                            toast.show({
                              message: `${player.name} is off the list`,
                              action: {
                                label: "Undo",
                                onClick: () => join.mutate({ names: [player.name], byScorekeeper: true }),
                              },
                            }),
                        },
                      )
                    }
                  >
                    <Trash />
                  </Button>
                )}
              />
            </section>
          </div>

          <aside className="col-span-12 space-y-12 lg:col-span-4 lg:col-start-9">
            <DrawPanel snapshot={snapshot} onDraw={() => setSheet({ kind: "draw" })} />
            <SettingsPanel
              key={`${registration.closesAt}-${registration.maxTeams}`}
              registration={registration}
              entrants={players.length}
              state={state}
              pending={settings.isPending}
              onSave={(next) => settings.mutate(next)}
            />
            <DeleteSection onDelete={() => setSheet({ kind: "delete" })} />
          </aside>
        </div>
      </div>

      <AddPlayersSheet
        open={sheet?.kind === "add"}
        snapshot={snapshot}
        pending={join.isPending}
        error={join.error}
        onClose={close}
        onSubmit={(names) =>
          join.mutate(
            { names, byScorekeeper: true },
            {
              onSuccess: () => {
                toast.show({ message: names.length === 1 ? `${names[0]} is on the list` : `${names.length} players added` });
                close();
              },
            },
          )
        }
      />
      <DrawSheet
        open={sheet?.kind === "draw"}
        snapshot={snapshot}
        pending={draw.isPending}
        onClose={close}
        onConfirm={(input) => draw.mutate(input, { onSettled: close })}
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

function DrawPanel({ snapshot, onDraw }: { snapshot: TournamentSnapshot; onDraw: () => void }) {
  const { players, tournament } = snapshot;
  const ready = players.length >= MIN_DRAW_PLAYERS;
  const teams = drawnTeamCount(players.length);
  const matches = matchCount(teams, tournament.format.legs);
  return (
    <section className="rounded-xs bg-surface p-6 md:p-7" aria-labelledby="draw-title">
      <p className="kicker mb-2">When everyone&apos;s in</p>
      <h2 id="draw-title" className="t-xl">
        Draw the teams
      </h2>
      <p className="mt-2 t-regular text-muted">
        {ready ? (
          <>
            {players.length} players make {teams} teams{players.length % 2 ? " (one plays solo)" : ""}:{" "}
            {matches} {matches === 1 ? "match" : "matches"}. Preview and reshuffle before anything is final.
          </>
        ) : (
          `You need at least ${MIN_DRAW_PLAYERS} players for two teams. ${
            players.length === 0 ? "None" : players.length === 1 ? "One" : "Two"
          } so far.`
        )}
      </p>
      <Button size="lg" className="mt-6 w-full" disabled={!ready} onClick={onDraw}>
        <Shuffle /> Draw teams
      </Button>
    </section>
  );
}

function AddPlayersSheet({
  open,
  snapshot,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  open: boolean;
  snapshot: TournamentSnapshot;
  pending: boolean;
  error: unknown;
  onClose: () => void;
  onSubmit: (names: string[]) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={(o) => !o && onClose()} kicker={snapshot.tournament.name} title="Add players">
      {/* Mounted only while open, so every visit starts from an empty list. */}
      <AddPlayersForm snapshot={snapshot} pending={pending} error={error} onClose={onClose} onSubmit={onSubmit} />
    </Sheet>
  );
}

function AddPlayersForm({
  snapshot,
  pending,
  error,
  onClose,
  onSubmit,
}: {
  snapshot: TournamentSnapshot;
  pending: boolean;
  error: unknown;
  onClose: () => void;
  onSubmit: (names: string[]) => void;
}) {
  const [names, setNames] = useState<string[]>([]);
  const room = MAX_PLAYERS - snapshot.players.length;
  const message = error instanceof Error ? error.message : undefined;
  return (
    <form
      className="space-y-8"
      onSubmit={(event) => {
        event.preventDefault();
        if (names.length && !pending) onSubmit(names);
      }}
    >
      <NamesInput
        value={names}
        onChange={setNames}
        label="Names"
        hint="One at a time, or paste a list: one per line or comma-separated."
        max={room}
        taken={snapshot.players}
        error={message}
        autoFocus
      />
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" className="max-sm:w-full" disabled={pending || names.length === 0}>
          {pending ? "Adding…" : names.length > 1 ? `Add ${names.length} players` : "Add player"}
        </Button>
        <Button variant="ghost" size="lg" className="max-sm:w-full" onClick={onClose} disabled={pending}>
          Cancel
        </Button>
      </div>
      <p className="t-small text-muted">
        Logged as added by the scorekeeper. You can add players after the deadline too, and the spots grow to fit.
      </p>
    </form>
  );
}
