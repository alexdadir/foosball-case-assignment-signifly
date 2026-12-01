"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRef, useState, type ReactNode } from "react";
import { useSession } from "@/client/hooks/use-admin";
import { usePlayer, type PlayerChoice } from "@/client/hooks/use-player";
import { useSignUpMutations } from "@/client/hooks/use-registration";
import { useSignedName } from "@/client/hooks/use-signed-name";
import { useTournament } from "@/client/hooks/use-tournament";
import type { SessionInfo } from "@/contracts";
import {
  DEFAULT_REGISTRATION,
  matchCount,
  signUpState,
  type SignUpState,
  type Team,
  type TournamentSnapshot,
} from "@/domain";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { ArrowRight, Check, Copy, Pencil, Share } from "@/ui/icons";
import { LiveDot, type ConnectionStatus } from "@/ui/live-dot";
import { Monogram } from "@/ui/monogram";
import { useNow } from "@/ui/relative-time";
import { Sheet } from "@/ui/sheet";
import { useToast } from "@/ui/toast";
import { TournamentDeletedView } from "../tournament/tournament-deleted-view";
import { TournamentTitle } from "../tournaments/tournament-title";
import { Roster } from "./roster";
import { nativeShare, useCanNativeShare, useCopy, useJoinUrl } from "./share";
import { CapacityMeter, DeadlineText, SignUpBadge } from "./sign-up-status";
import { TeamEntryForm } from "./team-entry-form";

type Panel = { kind: "auto" } | { kind: "another" } | { kind: "edit"; teamId: string };

/**
 * The page a sign-up link opens. Built for a phone, opened from Slack: what
 * this is and when it closes, a one-screen form with a live preview of your
 * team's tile, and who's in, updating live. After signing up it becomes your
 * receipt, with what happens next; once the fixtures are drawn the same
 * address turns into your scoreboard. Mid-tournament ("late entry") it's the
 * same form, and signing up drops you straight onto the scoreboard.
 */
export function SignUpApp({
  initialSnapshot,
  initialSession,
  initialPlayer,
}: {
  initialSnapshot: TournamentSnapshot;
  initialSession: SessionInfo;
  initialPlayer: PlayerChoice;
}) {
  const slug = initialSnapshot.tournament.slug;
  const { snapshot, connection, isDeleted } = useTournament(slug, initialSnapshot);
  const session = useSession(slug, initialSession);
  const player = usePlayer(slug, snapshot.teams, initialPlayer);
  const [signedName, setSignedName] = useSignedName();
  const { register, update, withdraw } = useSignUpMutations(slug);
  const now = useNow(15_000, snapshot.tournament.registration?.closesAt);
  const toast = useToast();

  const [panel, setPanel] = useState<Panel>({ kind: "auto" });
  const [justJoined, setJustJoined] = useState<string | null>(null);
  const [withdrawing, setWithdrawing] = useState<Team | null>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  if (isDeleted) return <TournamentDeletedView />;

  const { tournament, teams } = snapshot;
  const registration = tournament.registration ?? DEFAULT_REGISTRATION;
  const state = signUpState(tournament, teams.length, new Date(now));
  const late = tournament.status === "active";
  const mine = teams.filter((t) => session.teamIds.includes(t.id));

  const editing = panel.kind === "edit" ? mine.find((t) => t.id === panel.teamId) : undefined;
  const showForm = !editing && (mine.length === 0 || panel.kind === "another") && state.open;
  const scrollToPanel = () =>
    requestAnimationFrame(() => panelRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));

  let main: ReactNode;
  if (editing) {
    main = (
      <PanelSection kicker="Your team" title="Change your entry">
        <TeamEntryForm
          key={editing.id}
          variant="self"
          initial={editing}
          others={teams.filter((t) => t.id !== editing.id)}
          submitLabel="Save changes"
          pendingLabel="Saving…"
          pending={update.isPending}
          error={update.error}
          onCancel={() => setPanel({ kind: "auto" })}
          onSubmit={(entry) =>
            update.mutate(
              { teamId: editing.id, ...entry, actor: player.me?.name ?? (signedName || undefined) },
              {
                onSuccess: () => {
                  // Keep "Who are you?" pointing at a name that's still on the team.
                  const me = player.me?.team.id === editing.id ? player.me.name : null;
                  if (!me || !entry.members.includes(me)) player.choose(editing.id, entry.members[0]);
                  setPanel({ kind: "auto" });
                  scrollToPanel();
                },
              },
            )
          }
        />
      </PanelSection>
    );
  } else if (showForm) {
    main = (
      <PanelSection
        kicker={panel.kind === "another" ? "Another team" : late ? "Late entry" : "Sign up"}
        title={panel.kind === "another" ? "Sign up another team" : late ? "Join the tournament" : "Register your team"}
        aside={
          !state.open ? null : late ? (
            <>Takes a minute. Your matches go into the queue straight away, and this page becomes your scoreboard.</>
          ) : (
            <>
              Takes a minute. No account needed: this browser remembers your team, so you can change it later.
            </>
          )
        }
      >
        <TeamEntryForm
          // Remount once the name this device signed with before is known (after hydration), to prefill it.
          key={`new-${mine.length}-${panel.kind === "another" ? "" : signedName}`}
          variant="self"
          others={teams}
          suggestedName={panel.kind === "another" ? "" : signedName}
          submitLabel="Sign up"
          pendingLabel="Signing up…"
          pending={register.isPending}
          error={register.error}
          onCancel={panel.kind === "another" ? () => setPanel({ kind: "auto" }) : undefined}
          footnote="Your names show on the scoreboard and the office TV."
          onSubmit={(entry) =>
            register.mutate(entry, {
              onSuccess: ({ teamId }) => {
                // Your own team pre-answers "Who are you?" and prefills score entry once play starts.
                // A team signed up on someone else's behalf doesn't change who you are.
                if (panel.kind !== "another") {
                  player.choose(teamId, entry.members[0]);
                  setSignedName(entry.members[0]);
                }
                setJustJoined(teamId);
                setPanel({ kind: "auto" });
                scrollToPanel();
                if (late) toast.show({ message: "You're in. Your matches are in the queue. Good luck!", duration: 7000 });
              },
            })
          }
        />
      </PanelSection>
    );
  } else if (mine.length > 0) {
    main = (
      <div className="space-y-16">
        {[...mine].reverse().map((team) => (
          <YoureIn
            key={team.id}
            team={team}
            slug={slug}
            tournamentName={tournament.name}
            state={state}
            closesAt={registration.closesAt}
            celebrate={team.id === justJoined}
            onEdit={() => {
              setPanel({ kind: "edit", teamId: team.id });
              scrollToPanel();
            }}
            onWithdraw={() => setWithdrawing(team)}
          />
        ))}
        {state.open ? (
          <button
            type="button"
            onClick={() => {
              setPanel({ kind: "another" });
              scrollToPanel();
            }}
            className="hover-line t-regular text-muted hover:text-fg"
          >
            Signing up someone else too? Add another team
          </button>
        ) : null}
      </div>
    );
  } else {
    main = <Closed state={state} closesAt={registration.closesAt} maxTeams={registration.maxTeams} slug={slug} />;
  }

  return (
    <>
      <Hero snapshot={snapshot} state={state} />

      <div className="container-site pb-28">
        <div className="grid-site items-start gap-y-16">
          <div ref={panelRef} className="col-span-12 scroll-mt-6 lg:col-span-7">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={editing ? `edit-${editing.id}` : showForm ? `form-${panel.kind}` : mine.length ? "mine" : "closed"}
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
            <WhosIn
              teams={teams}
              maxTeams={registration.maxTeams}
              mine={session.teamIds}
              connection={connection}
            />
            <p className="mt-8 t-small text-muted">
              Running this tournament?{" "}
              <Link href={`/t/${slug}/admin`} className="hover-line text-fg">
                Scorekeeper view
              </Link>
            </p>
          </aside>
        </div>
      </div>

      <WithdrawSheet
        team={withdrawing}
        pending={withdraw.isPending}
        onClose={() => setWithdrawing(null)}
        onConfirm={(team) =>
          withdraw.mutate(
            { teamId: team.id, actor: player.me?.name ?? (signedName || undefined) },
            {
              onSuccess: () => {
                if (player.me?.team.id === team.id) player.forget();
                setWithdrawing(null);
                setPanel({ kind: "auto" });
              },
            },
          )
        }
      />
    </>
  );
}

function Hero({ snapshot, state }: { snapshot: TournamentSnapshot; state: SignUpState }) {
  const { tournament, teams } = snapshot;
  const { closesAt, maxTeams } = tournament.registration ?? DEFAULT_REGISTRATION;
  const { legs, targetScore, pointsForWin } = tournament.format;
  const spotsLeft = Math.max(0, maxTeams - teams.length);
  const ordered = [...teams].sort((a, b) => a.seed - b.seed);
  const late = tournament.status === "active";
  const played = snapshot.matches.filter((m) => m.result).length;

  return (
    <section className="container-site pt-6 pb-12 md:pt-14 md:pb-16">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 t-small text-muted">
        <SignUpBadge state={state} className="text-fg" />
        {state.open && closesAt ? (
          <span>
            Closes <DeadlineText iso={closesAt} show="countdown" />
          </span>
        ) : null}
        {late ? (
          <span className="tabular">
            Underway · {played} of {snapshot.matches.length} played
          </span>
        ) : null}
      </div>
      <TournamentTitle name={tournament.name} slug={tournament.slug} variant="hero" className="mt-4" />
      <p className="mt-5 max-w-[46ch] t-large text-muted">
        {state.open && late
          ? "It's already underway, and there's still room. Sign up and you play every team: your matches slot into the queue."
          : state.open
          ? "Grab a teammate, or play solo, and sign up. Everyone plays everyone, and the table sorts itself out."
          : state.reason === "full"
            ? "Every spot is taken. Here's who's playing."
            : "Sign-ups are closed. The fixtures get drawn soon, right here."}
      </p>

      <dl className="hairline mt-10 grid grid-cols-2 gap-x-6 gap-y-8 pt-6 md:mt-14 md:grid-cols-3">
        <Fact label="Spots left">
          <span className="t-h3 tabular">{spotsLeft}</span>
          <span className="ml-1.5 t-medium text-muted">of {maxTeams}</span>
          <CapacityMeter teams={ordered} maxTeams={maxTeams} className="mt-3 max-w-56" />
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
          <span className="block t-xl">{legs === 2 ? "Home and away" : "Everyone plays everyone"}</span>
          <span className="mt-1 block t-small text-muted">
            First to {targetScore} · {pointsForWin} points a win
            {late
              ? ` · joining adds ${teams.length * legs} matches`
              : teams.length >= 2
                ? ` · ${matchCount(teams.length, legs)} matches so far`
                : ""}
          </span>
        </Fact>
      </dl>
    </section>
  );
}

export function Fact({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <dt className="kicker mb-2">{label}</dt>
      <dd>{children}</dd>
    </div>
  );
}

export function PanelSection({
  kicker,
  title,
  aside,
  children,
}: {
  kicker: string;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section>
      <p className="kicker mb-3">{kicker}</p>
      <h2 className="t-h4">{title}</h2>
      {aside ? <p className="mt-3 max-w-[52ch] t-regular text-muted">{aside}</p> : null}
      <div className="mt-8">{children}</div>
    </section>
  );
}

/** The receipt: your tile, what happens next, and a way to bring your teammate along. */
function YoureIn({
  team,
  slug,
  tournamentName,
  state,
  closesAt,
  celebrate,
  onEdit,
  onWithdraw,
}: {
  team: Team;
  slug: string;
  tournamentName: string;
  state: SignUpState;
  closesAt: string | null;
  celebrate: boolean;
  onEdit: () => void;
  onWithdraw: () => void;
}) {
  const url = useJoinUrl(slug);
  const canShare = useCanNativeShare();
  const { copied, copy } = useCopy<"link">();
  const first = team.members[0]?.split(/\s+/)[0] ?? "";
  const teammate = team.members[1]?.split(/\s+/)[0];
  const shareText = `I signed us up for ${tournamentName} as ${team.name}. Have a look:`;

  return (
    <section aria-label="Your team">
      <p className="flex items-center gap-2 t-small">
        <span className="inline-flex size-5 items-center justify-center rounded-full bg-signal-green text-black">
          <Check size={12} strokeWidth={2.5} />
        </span>
        You&apos;re in
      </p>

      <div className="mt-6 flex items-center gap-5">
        <motion.span
          initial={celebrate ? { scale: 0.4, rotate: -12, opacity: 0 } : false}
          animate={{ scale: 1, rotate: 0, opacity: 1 }}
          transition={{ type: "spring", stiffness: 260, damping: 16, delay: 0.1 }}
          className="inline-flex"
        >
          <Monogram team={team} size="xl" />
        </motion.span>
        <div className="min-w-0">
          <h2 className="truncate t-h3">{team.name}</h2>
          <p className="truncate t-medium text-muted">{team.members.join(" & ")}</p>
        </div>
      </div>

      <p className="mt-10 max-w-[26ch] t-h4">See you at the table, {first}.</p>

      <ol className="mt-10">
        <Step number={1} title={teammate ? `Tell ${teammate}` : "Got a teammate?"}>
          {teammate ? (
            <>
              <p>Send the link so they know you&apos;re in, and can sign up friends.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" variant="outline" onClick={() => copy(url, "link")}>
                  {copied === "link" ? <Check /> : <Copy />}
                  {copied === "link" ? "Copied" : "Copy link"}
                </Button>
                {canShare ? (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => nativeShare({ title: tournamentName, text: shareText, url })}
                  >
                    <Share /> Share
                  </Button>
                ) : null}
              </div>
            </>
          ) : (
            <>
              <p>Playing solo is fine. If someone joins you, add them so they show up on the scoreboard.</p>
              <Button size="sm" variant="outline" className="mt-3" onClick={onEdit}>
                Add a teammate
              </Button>
            </>
          )}
        </Step>
        <Step
          number={2}
          title={
            state.open && closesAt ? (
              <>
                Sign-ups close <DeadlineText iso={closesAt} />
              </>
            ) : state.open ? (
              "The scorekeeper starts when everyone's in"
            ) : (
              "Sign-ups are closed"
            )
          }
        >
          <p>Then the fixtures are drawn. Every team plays every other team.</p>
        </Step>
        <Step number={3} title="Your first match shows up right here">
          <p>Keep this page. It turns into your scoreboard, with your next match at the top.</p>
        </Step>
      </ol>

      <div className="mt-10 flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={onEdit}>
          <Pencil /> Change entry
        </Button>
        <Button variant="ghost" className="text-muted hover:text-fg" onClick={onWithdraw}>
          Withdraw
        </Button>
      </div>
    </section>
  );
}

export function Step({ number, title, children }: { number: number; title: ReactNode; children: ReactNode }) {
  return (
    <li className="hairline hairline-soft grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3 py-5" style={{ ["--i" as string]: number }}>
      <span className="t-small text-muted tabular">0{number}</span>
      <div className="t-regular text-muted">
        <p className="mb-1 t-large text-fg">{title}</p>
        {children}
      </div>
    </li>
  );
}

function Closed({
  state,
  closesAt,
  maxTeams,
  slug,
}: {
  state: SignUpState;
  closesAt: string | null;
  maxTeams: number;
  slug: string;
}) {
  const full = !state.open && state.reason === "full";
  return (
    <section>
      <p className="kicker mb-3">{full ? "Full house" : "Sign-ups closed"}</p>
      <h2 className="max-w-[22ch] t-h4">
        {full ? (
          `All ${maxTeams} spots are taken.`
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
          ? "If a team drops out, its spot opens up right here. This page updates by itself."
          : "The fixtures get drawn soon, and this page turns into the scoreboard. Missed it? Ask the scorekeeper: they can still add a late team."}
      </p>
      <Link href={`/t/${slug}`} className="mt-8 inline-flex items-center gap-2 t-regular hover-line">
        Follow the tournament <ArrowRight />
      </Link>
    </section>
  );
}

function WhosIn({
  teams,
  maxTeams,
  mine,
  connection,
}: {
  teams: Team[];
  maxTeams: number;
  mine: string[];
  connection: ConnectionStatus;
}) {
  return (
    <section>
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <h2 className="kicker">
          Who&apos;s in · <span className="tabular">{teams.length}</span> of {maxTeams}
        </h2>
        <LiveDot status={connection} className={cn("t-small text-muted", connection === "live" && "max-sm:hidden")} />
      </div>
      {teams.length === 0 ? (
        <p className="mb-2 t-regular text-muted">Nobody yet. Be the first team on the board.</p>
      ) : null}
      <Roster teams={teams} maxTeams={maxTeams} mine={mine} />
    </section>
  );
}

function WithdrawSheet({
  team,
  pending,
  onClose,
  onConfirm,
}: {
  team: Team | null;
  pending: boolean;
  onClose: () => void;
  onConfirm: (team: Team) => void;
}) {
  return (
    <Sheet open={Boolean(team)} onOpenChange={(o) => !o && onClose()} kicker={team?.name} title="Withdraw your team?">
      {team ? (
        <div className="space-y-6">
          <p className="t-medium">
            {team.name} comes off the list and the spot opens up for someone else. You can sign up again while
            sign-ups are open.
          </p>
          <div className="flex gap-3">
            <Button size="lg" variant="danger" className="flex-1" disabled={pending} onClick={() => onConfirm(team)}>
              {pending ? "Withdrawing…" : "Withdraw team"}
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
