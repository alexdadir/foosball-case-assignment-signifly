"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { useSession } from "@/client/hooks/use-admin";
import { useSignUpMutations } from "@/client/hooks/use-registration";
import { useSignedName } from "@/client/hooks/use-signed-name";
import { useTournament } from "@/client/hooks/use-tournament";
import type { SessionInfo } from "@/contracts";
import {
  DEFAULT_REGISTRATION,
  drawnTeamCount,
  findSignedUpPlayer,
  signUpCapacity,
  signUpState,
  type Player,
  type Registration,
  type SignUpState,
  type TournamentSnapshot,
} from "@/domain";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Field, Input } from "@/ui/field";
import { ArrowRight, Check, Copy, Share } from "@/ui/icons";
import { LiveDot, type ConnectionStatus } from "@/ui/live-dot";
import { useNow } from "@/ui/relative-time";
import { Sheet } from "@/ui/sheet";
import { TournamentDeletedView } from "../tournament/tournament-deleted-view";
import { TournamentTitle } from "../tournaments/tournament-title";
import { nativeShare, useCanNativeShare, useCopy, useJoinUrl } from "../registration/share";
import { Fact, PanelSection, Step } from "../registration/sign-up-app";
import { DeadlineText, SignUpBadge } from "../registration/sign-up-status";
import { Initials } from "./draw-board";
import { PlayerMeter, PlayerRoster } from "./player-roster";

type Panel = "auto" | "another";

/**
 * The sign-up link for a random draw. Even quicker than signing up a team:
 * one field, your name. Then it's your receipt (you're on the list, here's
 * what happens next), and when the scorekeeper draws the teams the same
 * page turns into the scoreboard, showing who you're teamed up with.
 */
export function PlayerSignUpApp({
  initialSnapshot,
  initialSession,
}: {
  initialSnapshot: TournamentSnapshot;
  initialSession: SessionInfo;
}) {
  const slug = initialSnapshot.tournament.slug;
  const { snapshot, connection, isDeleted } = useTournament(slug, initialSnapshot);
  const session = useSession(slug, initialSession);
  const [signedName, setSignedName] = useSignedName();
  const { join, leave } = useSignUpMutations(slug);
  const now = useNow(15_000, snapshot.tournament.registration?.closesAt);

  const [panel, setPanel] = useState<Panel>("auto");
  const [justJoined, setJustJoined] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<Player | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  if (isDeleted) return <TournamentDeletedView />;

  const { tournament, players } = snapshot;
  const registration = tournament.registration ?? { ...DEFAULT_REGISTRATION, entry: "players" as const };
  const capacity = signUpCapacity(registration);
  const state = signUpState(tournament, players.length, new Date(now));
  const mine = players.filter((p) => session.playerIds.includes(p.id));
  const showForm = (mine.length === 0 || panel === "another") && state.open;
  const scrollToPanel = () =>
    requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));

  let main: ReactNode;
  if (showForm) {
    const another = panel === "another";
    main = (
      <PanelSection
        kicker={another ? "Someone else" : "Sign up"}
        title={another ? "Put someone else on the list" : "Count me in"}
        aside={
          another ? (
            <>Their name goes on the list. They can take it off again from this browser, or ask the scorekeeper.</>
          ) : (
            <>Just your name. No team needed: you get a teammate at random when the teams are drawn.</>
          )
        }
      >
        <PlayerEntryForm
          // Remount once the name this device signed with before is known (after hydration), to prefill it.
          key={another ? "another" : `self-${signedName}`}
          players={players}
          suggestedName={another ? "" : signedName}
          self={!another}
          pending={join.isPending}
          error={join.error}
          onCancel={another ? () => setPanel("auto") : undefined}
          onSubmit={(name) =>
            join.mutate(
              { names: [name] },
              {
                onSuccess: ({ playerIds }) => {
                  // Remembered so the scoreboard can find your team once it's drawn.
                  if (!another) setSignedName(name);
                  setJustJoined(playerIds[0] ?? null);
                  setPanel("auto");
                  scrollToPanel();
                },
              },
            )
          }
        />
      </PanelSection>
    );
  } else if (mine.length > 0) {
    main = (
      <div className="space-y-16">
        {[...mine].reverse().map((player) => (
          <OnTheList
            key={player.id}
            player={player}
            slug={slug}
            tournamentName={tournament.name}
            state={state}
            closesAt={registration.closesAt}
            celebrate={player.id === justJoined}
            onLeave={() => setLeaving(player)}
          />
        ))}
        {state.open ? (
          <button
            type="button"
            onClick={() => {
              setPanel("another");
              scrollToPanel();
            }}
            className="hover-line t-regular text-muted hover:text-fg"
          >
            Signing up a colleague too? Put them on the list
          </button>
        ) : null}
      </div>
    );
  } else {
    main = <Closed state={state} closesAt={registration.closesAt} capacity={capacity} slug={slug} />;
  }

  return (
    <>
      <Hero snapshot={snapshot} registration={registration} state={state} />

      <div className="container-site pb-28">
        <div className="grid-site items-start gap-y-16">
          <div ref={panelRef} className="col-span-12 scroll-mt-6 lg:col-span-7">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={showForm ? `form-${panel}` : mine.length ? "mine" : "closed"}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8, transition: { duration: 0.15 } }}
                transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
              >
                {main}
              </motion.div>
            </AnimatePresence>
          </div>

          <aside className="col-span-12 lg:col-span-4 lg:col-start-9" aria-label="Who's in">
            <WhosIn players={players} capacity={capacity} mine={session.playerIds} connection={connection} />
            <p className="mt-8 t-small text-muted">
              Running this tournament?{" "}
              <Link href={`/t/${slug}/admin`} className="hover-line text-fg">
                Scorekeeper view
              </Link>
            </p>
          </aside>
        </div>
      </div>

      <LeaveSheet
        player={leaving}
        pending={leave.isPending}
        onClose={() => setLeaving(null)}
        onConfirm={(player) =>
          leave.mutate(
            { playerId: player.id, actor: signedName || undefined },
            {
              onSuccess: () => {
                setLeaving(null);
                setPanel("auto");
              },
            },
          )
        }
      />
    </>
  );
}

function Hero({
  snapshot,
  registration,
  state,
}: {
  snapshot: TournamentSnapshot;
  registration: Registration;
  state: SignUpState;
}) {
  const { tournament, players } = snapshot;
  const { closesAt } = registration;
  const capacity = signUpCapacity(registration);
  const { legs, targetScore } = tournament.format;
  const spotsLeft = Math.max(0, capacity - players.length);
  const teams = drawnTeamCount(players.length);

  return (
    <section className="container-site pt-6 pb-12 md:pt-14 md:pb-16">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 t-small text-muted">
        <SignUpBadge state={state} className="text-fg" />
        {state.open && closesAt ? (
          <span>
            Closes <DeadlineText iso={closesAt} show="countdown" />
          </span>
        ) : null}
        <span>Random teams</span>
      </div>
      <TournamentTitle name={tournament.name} slug={tournament.slug} variant="hero" className="mt-4" />
      <p className="mt-5 max-w-[46ch] t-large text-muted">
        {state.open
          ? "Sign up on your own. When everyone's in, the teams of two are drawn at random: a new teammate, and a fair shot for everyone."
          : state.reason === "full"
            ? "Every spot is taken. Here's who's on the list for the draw."
            : "Sign-ups are closed. The teams get drawn soon, right here."}
      </p>

      <dl className="hairline mt-10 grid grid-cols-2 gap-x-6 gap-y-8 pt-6 md:mt-14 md:grid-cols-3">
        <Fact label="Spots left">
          <span className="t-h3 tabular">{spotsLeft}</span>
          <span className="ml-1.5 t-medium text-muted">of {capacity}</span>
          <PlayerMeter count={players.length} capacity={capacity} className="mt-3 max-w-56" />
        </Fact>
        <Fact label="Sign-ups close">
          {closesAt ? (
            <>
              <DeadlineText iso={closesAt} className="block t-xl" />
              <span className="mt-1 block t-small text-muted">
                {state.open ? <DeadlineText iso={closesAt} show="countdown" /> : "Closed"}
              </span>
            </>
          ) : (
            <>
              <span className="block t-xl">When the scorekeeper says</span>
              <span className="mt-1 block t-small text-muted">No fixed deadline</span>
            </>
          )}
        </Fact>
        <Fact label="Format" className="col-span-2 md:col-span-1">
          <span className="block t-xl">Random teams of two</span>
          <span className="mt-1 block t-small text-muted">
            First to {targetScore} · {legs === 2 ? "home and away" : "everyone plays everyone"}
            {players.length >= 3 ? ` · ${teams} teams so far` : ""}
          </span>
        </Fact>
      </dl>
    </section>
  );
}

/** Just a name, checked against the list as you type. */
function PlayerEntryForm({
  players,
  suggestedName,
  self,
  pending,
  error,
  onSubmit,
  onCancel,
}: {
  players: Player[];
  suggestedName: string;
  self: boolean;
  pending: boolean;
  error: unknown;
  onSubmit: (name: string) => void;
  onCancel?: () => void;
}) {
  const [name, setName] = useState(suggestedName);
  const [submitted, setSubmitted] = useState(false);
  const [dismissedError, setDismissedError] = useState<unknown>(null);
  const serverError = error && error !== dismissedError && error instanceof Error ? error.message : null;
  const taken = findSignedUpPlayer(players, name);
  const problem = !name.trim()
    ? submitted
      ? self
        ? "Add your name"
        : "Add their name"
      : undefined
    : taken
      ? `${taken.name} is already on the list.`
      : (serverError ?? undefined);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    if (!name.trim() || taken || pending) {
      event.currentTarget.querySelector<HTMLElement>("input")?.focus();
      return;
    }
    onSubmit(name.trim().replace(/\s+/g, " "));
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="flex items-center gap-4 rounded-xs bg-surface px-4 py-4 md:gap-5 md:px-5" aria-hidden="true">
        <Initials name={name || "?"} size="lg" className="bg-bg" />
        <div className="min-w-0">
          <p className="kicker">On the list</p>
          <p className={cn("truncate t-large", !name.trim() && "text-muted")}>{name.trim() || (self ? "Your name" : "Their name")}</p>
          <p className="truncate t-small text-muted">Teammate: drawn at random</p>
        </div>
      </div>

      <Field
        className="mt-8"
        label={self ? "Your name" : "Their name"}
        hint="Full names work best, so your teammate can find you."
        error={problem}
      >
        <Input
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setDismissedError(error);
          }}
          placeholder="First and last name"
          autoComplete={self ? "name" : "off"}
          autoCapitalize="words"
          maxLength={40}
          invalid={Boolean(problem)}
        />
      </Field>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        <Button type="submit" size="lg" className="max-sm:w-full" disabled={pending}>
          {pending ? "Signing up…" : self ? "Count me in" : "Put them on the list"}
        </Button>
        {onCancel ? (
          <Button variant="ghost" size="lg" className="max-sm:w-full" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
        ) : null}
      </div>
      <p className="mt-4 max-w-[52ch] t-small text-muted">Names show on the scoreboard and the office TV.</p>
    </form>
  );
}

/** The receipt: you're on the list, here's what happens next, and bring your colleagues. */
function OnTheList({
  player,
  slug,
  tournamentName,
  state,
  closesAt,
  celebrate,
  onLeave,
}: {
  player: Player;
  slug: string;
  tournamentName: string;
  state: SignUpState;
  closesAt: string | null;
  celebrate: boolean;
  onLeave: () => void;
}) {
  const url = useJoinUrl(slug);
  const canShare = useCanNativeShare();
  const { copied, copy } = useCopy<"link">();
  const first = player.name.split(/\s+/)[0] ?? "";

  return (
    <section aria-label="You're on the list">
      <p className="flex items-center gap-2 t-small">
        <span className="inline-flex size-5 items-center justify-center rounded-full bg-signal-green text-black">
          <Check size={12} strokeWidth={2.5} />
        </span>
        You&apos;re on the list
      </p>

      <div className="mt-6 flex items-center gap-5">
        <motion.span
          initial={celebrate ? { scale: 0.4, rotate: -12, opacity: 0 } : false}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 16, delay: 0.1 }}
          className="inline-flex"
        >
          <Initials name={player.name} size="xl" className="bg-signal-green text-black" />
        </motion.span>
        <div className="min-w-0">
          <h2 className="truncate t-h3">{player.name}</h2>
          <p className="truncate t-medium text-muted">Teammate: drawn at random</p>
        </div>
      </div>

      <p className="mt-10 max-w-[26ch] t-h4">See you at the draw, {first}.</p>

      <ol className="mt-10">
        <Step number={1} title="Bring your colleagues">
          <p>The more names on the list, the more teams in the draw.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => copy(url, "link")}>
              {copied === "link" ? <Check /> : <Copy />}
              {copied === "link" ? "Copied" : "Copy link"}
            </Button>
            {canShare ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() =>
                  nativeShare({
                    title: tournamentName,
                    text: `I'm in for ${tournamentName}. Sign up, teams are drawn at random:`,
                    url,
                  })
                }
              >
                <Share /> Share
              </Button>
            ) : null}
          </div>
        </Step>
        <Step
          number={2}
          title={
            state.open && closesAt ? (
              <>
                The teams are drawn after <DeadlineText iso={closesAt} />
              </>
            ) : (
              "The scorekeeper draws the teams when everyone's in"
            )
          }
        >
          <p>Pairs, at random. With an odd number of players, one of you plays solo.</p>
        </Step>
        <Step number={3} title="Your teammate shows up right here">
          <p>Keep this page. It turns into your scoreboard, with your team and your next match at the top.</p>
        </Step>
      </ol>

      <div className="mt-10">
        <Button variant="ghost" className="text-muted hover:text-fg" onClick={onLeave}>
          Take me off the list
        </Button>
      </div>
    </section>
  );
}

function Closed({
  state,
  closesAt,
  capacity,
  slug,
}: {
  state: SignUpState;
  closesAt: string | null;
  capacity: number;
  slug: string;
}) {
  const full = !state.open && state.reason === "full";
  return (
    <section>
      <p className="kicker mb-3">{full ? "Full house" : "Sign-ups closed"}</p>
      <h2 className="max-w-[22ch] t-h4">
        {full ? (
          `All ${capacity} spots are taken.`
        ) : closesAt ? (
          <>
            Sign-ups closed <DeadlineText iso={closesAt} />.
          </>
        ) : (
          "Sign-ups are closed."
        )}
      </h2>
      <p className="mt-5 max-w-[46ch] t-large text-muted">
        {full
          ? "If someone drops out, their spot opens up right here. This page updates by itself."
          : "The teams get drawn soon, and this page turns into the scoreboard. Missed it? Ask the scorekeeper: they can still add you before the draw."}
      </p>
      <Link href={`/t/${slug}`} className="mt-8 inline-flex items-center gap-2 t-regular hover-line">
        Follow the tournament <ArrowRight />
      </Link>
    </section>
  );
}

function WhosIn({
  players,
  capacity,
  mine,
  connection,
}: {
  players: Player[];
  capacity: number;
  mine: string[];
  connection: ConnectionStatus;
}) {
  return (
    <section>
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="kicker">
          Who&apos;s in · <span className="tabular">{players.length}</span> of {capacity}
        </h2>
        <LiveDot status={connection} className={cn("t-small text-muted", connection === "live" && "max-sm:hidden")} />
      </div>
      {players.length === 0 ? <p className="mb-2 t-regular text-muted">Nobody yet. Be the first name on the list.</p> : null}
      <PlayerRoster players={players} capacity={capacity} mine={mine} />
    </section>
  );
}

function LeaveSheet({
  player,
  pending,
  onClose,
  onConfirm,
}: {
  player: Player | null;
  pending: boolean;
  onClose: () => void;
  onConfirm: (player: Player) => void;
}) {
  return (
    <Sheet
      open={Boolean(player)}
      onOpenChange={(o) => !o && onClose()}
      title={player ? `Take ${player.name} off the list?` : "Take off the list?"}
    >
      {player ? (
        <div className="space-y-6">
          <p className="t-medium">
            {player.name.split(/\s+/)[0]} won&apos;t be in the draw, and the spot opens up for someone else. Signing up
            again works any time while sign-ups are open.
          </p>
          <div className="flex gap-3">
            <Button size="lg" variant="danger" className="flex-1" disabled={pending} onClick={() => onConfirm(player)}>
              {pending ? "Taking off…" : "Take off the list"}
            </Button>
            <Button size="lg" variant="outline" onClick={onClose}>
              Keep my spot
            </Button>
          </div>
        </div>
      ) : null}
    </Sheet>
  );
}
