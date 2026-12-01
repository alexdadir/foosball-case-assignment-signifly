"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { tournamentClient } from "@/client/api/tournament-client";
import { CreateTournamentSchema, MAX_PLAYERS, MAX_TEAMS, MIN_TEAMS, type CreateTournamentInput } from "@/contracts";
import {
  TEAM_COLORS,
  colorForIndex,
  defaultTeamName,
  drawnTeamCount,
  isPast,
  matchCount,
  MIN_DRAW_PLAYERS,
  PLAYERS_PER_TEAM,
  resolveTeamNames,
  uniqueShortNames,
  type TeamColor,
} from "@/domain";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Field, Input } from "@/ui/field";
import { Check, Close, Plus, Share, Shuffle, Users } from "@/ui/icons";
import { Monogram } from "@/ui/monogram";
import { useToast } from "@/ui/toast";
import { DrawBoard } from "../draw/draw-board";
import { NamesInput } from "../draw/names-input";
import { useDraw } from "../draw/use-draw";
import { DeadlinePicker } from "../registration/deadline-picker";
import { DeadlineText } from "../registration/sign-up-status";
import { SpotsStepper } from "../registration/spots-stepper";

type TeamDraft = { key: number; name: string; player1: string; player2: string; color: TeamColor };
/**
 * How it starts: teams sign up through a shared link first; the
 * scorekeeper enters who's here and play starts now (others can still join
 * while it's played); or random teams, drawn from a list of single players
 * that the scorekeeper types in and/or that fills up through a shared link.
 */
type Mode = "signups" | "manual" | "draw";

const emptyTeam = (key: number): TeamDraft => ({ key, name: "", player1: "", player2: "", color: colorForIndex(key) });
const isBlank = (t: TeamDraft) => !t.name.trim() && !t.player1.trim() && !t.player2.trim();
const SPRING = { duration: 0.35, ease: [0.22, 1, 0.36, 1] } as const;

export function CreateTournamentForm() {
  const router = useRouter();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [name, setName] = useState("");
  const [mode, setMode] = useState<Mode>("signups");
  const [closesAt, setClosesAt] = useState<string | null>(null);
  const [maxTeams, setMaxTeams] = useState(MAX_TEAMS);
  const [openToOthers, setOpenToOthers] = useState(true);
  const [teams, setTeams] = useState<TeamDraft[]>([]);
  const [nextKey, setNextKey] = useState(0);
  const [targetScore, setTargetScore] = useState(10);
  const [legs, setLegs] = useState<1 | 2>(1);
  const [pin, setPin] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Random teams: the names so far, whether others add theirs through a link, and how many fit.
  const [drawNames, setDrawNames] = useState<string[]>([]);
  const [drawSignUps, setDrawSignUps] = useState(true);
  const [spotsSetting, setMaxPlayers] = useState(MAX_PLAYERS);
  // Never fewer spots than names already listed.
  const playerSpotsMin = Math.max(MIN_TEAMS, drawnTeamCount(drawNames.length)) * PLAYERS_PER_TEAM;
  const maxPlayers = Math.max(spotsSetting, playerSpotsMin);

  const signUps = mode === "signups";
  const draw = mode === "draw";
  const drawOpen = draw && drawSignUps;
  const drawPlayers = useMemo(() => drawNames.map((n) => ({ id: n, name: n })), [drawNames]);
  // Drawing right here only when nobody else signs up: otherwise the draw happens once everyone's in.
  const preview = useDraw(drawPlayers, draw && !drawSignUps && drawNames.length >= MIN_DRAW_PLAYERS);
  const usesSignUpSettings = signUps || drawOpen;

  const input: CreateTournamentInput = drawOpen
    ? {
        name,
        pin,
        format: { targetScore, legs },
        teams: [],
        players: drawNames,
        registration: { closesAt, maxTeams: maxPlayers / PLAYERS_PER_TEAM, entry: "players" },
        startNow: false,
      }
    : draw
      ? {
          name,
          pin,
          format: { targetScore, legs },
          // The draw on screen becomes the teams, named after their players.
          teams: preview.teams.map((group, i) => ({ name: "", color: colorForIndex(i), members: group.map((p) => p.name) })),
          registration: null,
          startNow: true,
        }
      : {
          name,
          pin,
          format: { targetScore, legs },
          teams: teams.map((t) => ({
            name: t.name,
            color: t.color,
            members: [t.player1, t.player2].map((p) => p.trim()).filter(Boolean),
          })),
          registration: signUps
            ? { closesAt, maxTeams, entry: "teams" }
            : openToOthers
              ? { closesAt: null, maxTeams: MAX_TEAMS, entry: "teams" }
              : null,
          startNow: !signUps,
        };
  const parsed = CreateTournamentSchema.safeParse(input);
  const errors = new Map<string, string>();
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".");
      if (!errors.has(key)) errors.set(key, issue.message);
    }
  }
  if (draw && !drawOpen && drawNames.length < MIN_DRAW_PLAYERS) {
    errors.set(
      "players",
      `Add at least ${MIN_DRAW_PLAYERS} names to draw two teams, or let others sign up with a link.`,
    );
  }
  const deadlinePast = usesSignUpSettings && closesAt !== null && isPast(closesAt, new Date());
  if (deadlinePast) errors.set("registration.closesAt", "That time has passed. Pick one in the future.");
  const valid = parsed.success && !deadlinePast && !errors.has("players");
  const error = (path: string) => (submitted ? errors.get(path) : undefined);
  // What each team will be called: its chosen name, or its players' names.
  const resolvedNames = resolveTeamNames(input.teams);
  const shortNames = uniqueShortNames(resolvedNames.map((n) => n || "?"));
  const teamLimit = signUps ? maxTeams : MAX_TEAMS;

  function updateTeam(key: number, patch: Partial<TeamDraft>) {
    setTeams((all) => all.map((t) => (t.key === key ? { ...t, ...patch } : t)));
  }

  function cycleColor(team: TeamDraft) {
    const used = new Set(teams.filter((t) => t.key !== team.key).map((t) => t.color));
    const start = TEAM_COLORS.indexOf(team.color);
    for (let i = 1; i <= TEAM_COLORS.length; i++) {
      const color = TEAM_COLORS[(start + i) % TEAM_COLORS.length];
      if (!used.has(color)) return updateTeam(team.key, { color });
    }
  }

  function addTeams(count: number, from: TeamDraft[] = teams) {
    const used = new Set(from.map((t) => t.color));
    const added = Array.from({ length: count }, (_, i) => {
      const color = TEAM_COLORS.find((c) => !used.has(c)) ?? colorForIndex(nextKey + i);
      used.add(color);
      return { ...emptyTeam(nextKey + i), color };
    });
    setTeams([...from, ...added]);
    setNextKey((k) => k + count);
  }

  function chooseMode(next: Mode) {
    if (next === mode) return;
    setMode(next);
    if (next === "draw") {
      // Names already typed into teams carry over to the list for the draw.
      if (drawNames.length === 0) {
        const known = teams.flatMap((t) => [t.player1, t.player2]).map((p) => p.trim()).filter(Boolean);
        setDrawNames([...new Map(known.map((n) => [n.toLowerCase(), n])).values()].slice(0, MAX_PLAYERS));
      }
    } else if (next === "manual") {
      // Entering teams by hand: start from a few empty rows, as before.
      const kept = teams.filter((t) => !isBlank(t));
      addTeams(Math.max(0, 4 - kept.length), kept);
    } else {
      // Sign-ups: keep only the teams actually filled in; the rest will sign up.
      const kept = teams.filter((t) => !isBlank(t));
      setTeams(kept);
      setMaxTeams((m) => Math.max(m, kept.length, MIN_TEAMS));
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setServerError(null);
    if (!valid || !parsed.success) {
      // Scroll to and focus the first invalid field once aria-invalid renders.
      requestAnimationFrame(() => {
        const invalid = formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        invalid?.scrollIntoView({ behavior: "smooth", block: "center" });
        invalid?.focus({ preventScroll: true });
      });
      return;
    }
    setPending(true);
    try {
      const { slug } = await tournamentClient.create(parsed.data);
      if (drawOpen) toast.show({ message: "Sign-ups are open. Share the link, and draw the teams when everyone's in." });
      else if (draw) toast.show({ message: `${preview.teams.length} teams drawn. Game on!` });
      else if (signUps) toast.show({ message: "Sign-ups are open. Share the link and watch the teams roll in." });
      else if (openToOthers) toast.show({ message: "Game on. Share the link: others can join while you play." });
      router.push(`/t/${slug}/admin`);
    } catch (e) {
      setServerError(e instanceof Error ? e.message : "Could not create the tournament.");
      setPending(false);
    }
  }

  const drawTeamCount = drawOpen ? maxPlayers / PLAYERS_PER_TEAM : preview.teams.length;
  const total = matchCount(draw ? drawTeamCount : signUps ? maxTeams : teams.length, legs);
  const teamsError = error("teams");
  const playersError = error("players") ?? error("players.0");

  return (
    <form ref={formRef} onSubmit={submit} noValidate className="container-site pb-40">
      <Section number="01" title="Name it">
        <Field label="Tournament name" error={error("name")}>
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Winter Cup 2026"
            maxLength={60}
            invalid={Boolean(error("name"))}
            className="t-h4"
          />
        </Field>
      </Section>

      <Section
        number="02"
        title="Teams"
        aside={
          draw ? (
            <>
              Teams of two, drawn at random: great for mixing the office. With an odd number of players, one plays
              solo.
            </>
          ) : signUps ? (
            <>Everyone signs their own team up from a link. You keep the final say: add, edit or remove any team.</>
          ) : (
            <>
              Enter the teams who are here. {teams.length} of {MAX_TEAMS} · tap a tile to change its colour.
              <br />
              Just add the players — team names are optional and default to &ldquo;Alex &amp; Signe&rdquo;.
            </>
          )
        }
      >
        <div role="radiogroup" aria-label="How teams get in" className="grid gap-3 lg:grid-cols-3">
          <ModeOption
            selected={signUps}
            onSelect={() => chooseMode("signups")}
            icon={<Share size={20} />}
            title="Teams sign up"
            badge="Easiest"
          >
            Share a link. Each team registers itself in a minute, and shows up live.
          </ModeOption>
          <ModeOption
            selected={draw}
            onSelect={() => chooseMode("draw")}
            icon={<Shuffle size={20} />}
            title="Random teams"
          >
            Everyone signs up on their own, or you list the names. Teams of two are drawn at random.
          </ModeOption>
          <ModeOption
            selected={mode === "manual"}
            onSelect={() => chooseMode("manual")}
            icon={<Users size={20} />}
            title="Start playing now"
          >
            Enter the teams who are here and play right away. Others can still join while you play.
          </ModeOption>
        </div>

        <AnimatePresence initial={false}>
          {signUps ? (
            <motion.div
              key="signup-settings"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={SPRING}
              className="overflow-hidden"
            >
              <div className="grid gap-x-10 gap-y-10 pt-10 md:grid-cols-[minmax(0,1fr)_auto]">
                <fieldset>
                  <legend className="kicker mb-3">Sign-ups close</legend>
                  <DeadlinePicker value={closesAt} onChange={setClosesAt} error={error("registration.closesAt")} />
                </fieldset>
                <fieldset>
                  <legend className="kicker mb-3">Spots</legend>
                  <SpotsStepper
                    value={maxTeams}
                    min={Math.max(MIN_TEAMS, teams.length)}
                    max={MAX_TEAMS}
                    onChange={setMaxTeams}
                  />
                  <p className="mt-3 t-small text-muted">
                    {error("registration.maxTeams") ?? `Up to ${MAX_TEAMS} teams fit the grid.`}
                  </p>
                </fieldset>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <AnimatePresence initial={false} mode="popLayout">
          {draw ? (
            <motion.div
              key="draw"
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={{ opacity: 0, height: 0 }}
              transition={SPRING}
              className="overflow-hidden"
            >
              <div className="space-y-10 pt-10">
                <NamesInput
                  value={drawNames}
                  onChange={setDrawNames}
                  label={drawSignUps ? "Already know who's playing? (optional)" : "Who's playing?"}
                  hint={
                    drawNames.length >= MIN_DRAW_PLAYERS
                      ? `${drawNames.length} players → ${drawnTeamCount(drawNames.length)} teams${
                          drawNames.length % 2 ? ", one of them solo" : ""
                        }.`
                      : drawSignUps
                        ? "Add names now, or leave it to the link. Paste a whole list from Slack: one per line or comma-separated."
                        : "Type names, or paste a whole list from Slack: one per line or comma-separated."
                  }
                  error={playersError}
                  max={drawOpen ? maxPlayers : MAX_PLAYERS}
                />

                <Checkbox
                  checked={drawSignUps}
                  onChange={setDrawSignUps}
                  title="Others sign up with a link"
                >
                  Share a link and everyone adds their own name. When everyone&apos;s in, you draw the teams from the
                  scorekeeper page. Unticked, you draw the teams right here and play starts now.
                </Checkbox>

                <AnimatePresence initial={false} mode="wait">
                  {drawSignUps ? (
                    <motion.div
                      key="draw-signups"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6, transition: { duration: 0.15 } }}
                      transition={SPRING}
                      className="grid gap-x-10 gap-y-10 md:grid-cols-[minmax(0,1fr)_auto]"
                    >
                      <fieldset>
                        <legend className="kicker mb-3">Sign-ups close</legend>
                        <DeadlinePicker value={closesAt} onChange={setClosesAt} error={error("registration.closesAt")} />
                      </fieldset>
                      <fieldset>
                        <legend className="kicker mb-3">Spots</legend>
                        <SpotsStepper
                          value={maxPlayers}
                          min={playerSpotsMin}
                          max={MAX_PLAYERS}
                          step={PLAYERS_PER_TEAM}
                          unit="players"
                          onChange={setMaxPlayers}
                        />
                        <p className="mt-3 t-small text-muted">
                          {error("registration.maxTeams") ??
                            `Players, two per team: up to ${maxPlayers / PLAYERS_PER_TEAM} teams.`}
                        </p>
                      </fieldset>
                    </motion.div>
                  ) : (
                    <motion.section
                      key="draw-preview"
                      aria-label="The draw"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6, transition: { duration: 0.15 } }}
                      transition={SPRING}
                    >
                      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
                        <div>
                          <p className="kicker mb-1">The draw</p>
                          <p className="t-small text-muted">
                            {preview.teams.length
                              ? "Not happy with it? Shuffle again. It's only final once you create the tournament."
                              : "The teams appear here as soon as there are three names."}
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={preview.shuffle}
                          disabled={preview.teams.length === 0}
                        >
                          <Shuffle /> Shuffle
                        </Button>
                      </div>
                      {preview.teams.length ? (
                        <DrawBoard teams={preview.teams} round={preview.round} className="md:grid-cols-3" />
                      ) : (
                        <div className="grid grid-cols-1 gap-2.5 min-[420px]:grid-cols-2 md:grid-cols-3" aria-hidden="true">
                          {[0, 1, 2].map((i) => (
                            <div key={i} className="h-32 rounded-xs border border-dashed border-fg/20" />
                          ))}
                        </div>
                      )}
                    </motion.section>
                  )}
                </AnimatePresence>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        {!draw ? (
          <div className={cn(signUps ? "mt-12" : "mt-8")}>
            {signUps ? (
              <div className="mb-2">
                <p className="t-medium">Already know some teams?</p>
                <p className="t-small text-muted">
                  Add them now, optional. They take a spot each; everyone else signs up with the link.
                </p>
              </div>
            ) : null}
            <ul>
              <AnimatePresence initial={false}>
                {teams.map((team, i) => {
                  const p1Error = error(`teams.${i}.members`) ?? error(`teams.${i}.members.0`);
                  const p2Error = error(`teams.${i}.members.1`);
                  const nameError = error(`teams.${i}.name`);
                  return (
                    <motion.li
                      key={team.key}
                      layout
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={SPRING}
                      className="hairline hairline-soft overflow-hidden"
                    >
                      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-start gap-x-4 gap-y-4 py-5 md:grid-cols-[auto_minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto]">
                        <button
                          type="button"
                          onClick={() => cycleColor(team)}
                          className="mt-3 transition-transform active:scale-90"
                          aria-label={`Change colour for team ${i + 1}`}
                        >
                          <Monogram
                            team={{
                              name: resolvedNames[i],
                              shortName: resolvedNames[i] ? shortNames[i] : String(i + 1),
                              color: team.color,
                            }}
                            size="md"
                          />
                        </button>
                        <Field label="Player 1" error={p1Error}>
                          <Input
                            value={team.player1}
                            onChange={(e) => updateTeam(team.key, { player1: e.target.value })}
                            placeholder="Name"
                            maxLength={40}
                            invalid={Boolean(p1Error)}
                          />
                        </Field>
                        <button
                          type="button"
                          onClick={() => setTeams((all) => all.filter((t) => t.key !== team.key))}
                          disabled={!signUps && teams.length <= MIN_TEAMS}
                          className="order-none mt-3 inline-flex size-10 items-center justify-center rounded-full text-muted transition-colors hover:bg-surface hover:text-fg disabled:opacity-25 md:order-last"
                          aria-label={`Remove team ${i + 1}`}
                        >
                          <Close />
                        </button>
                        <Field
                          label="Player 2 (optional)"
                          error={p2Error}
                          className="col-span-3 col-start-1 md:col-span-1 md:col-start-auto"
                        >
                          <Input
                            value={team.player2}
                            onChange={(e) => updateTeam(team.key, { player2: e.target.value })}
                            placeholder="Name"
                            maxLength={40}
                            invalid={Boolean(p2Error)}
                          />
                        </Field>
                        <Field
                          label={`Team ${i + 1} name`}
                          error={nameError}
                          className="col-span-3 col-start-1 md:col-span-1 md:col-start-auto"
                        >
                          <Input
                            value={team.name}
                            onChange={(e) => updateTeam(team.key, { name: e.target.value })}
                            placeholder={defaultTeamName([team.player1, team.player2]) || "Optional"}
                            maxLength={40}
                            invalid={Boolean(nameError)}
                          />
                        </Field>
                      </div>
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
            {teamsError ? (
              <p className="mt-2 t-small text-red" aria-live="polite">
                {teamsError}
              </p>
            ) : null}
            <Button
              variant="outline"
              onClick={() => addTeams(1)}
              disabled={teams.length >= teamLimit}
              className="mt-6"
            >
              <Plus /> {signUps && teams.length === 0 ? "Add a team now" : "Add team"}
            </Button>
            {!signUps ? (
              <Checkbox
              checked={openToOthers}
              onChange={setOpenToOthers}
              title="Others can join while you play"
              className="mt-10"
            >
              Share the link: a team that joins later plays everyone, and its matches slot into the queue. Close
              sign-ups any time. Unticked, only you can add teams.
            </Checkbox>
            ) : null}
          </div>
        ) : null}
      </Section>

      <Section number="03" title="Format">
        <div className="grid gap-10 md:grid-cols-2">
          <Segmented
            label="Games are played to"
            value={targetScore}
            onChange={setTargetScore}
            options={[
              { value: 5, label: "5" },
              { value: 7, label: "7" },
              { value: 10, label: "10" },
            ]}
          />
          <Segmented
            label="Each pair plays"
            value={legs}
            onChange={setLegs}
            options={[
              { value: 1, label: "Once" },
              { value: 2, label: "Twice (home & away)" },
            ]}
          />
        </div>
        <p className="mt-6 t-regular text-muted">
          {drawOpen
            ? `Up to ${maxPlayers} players in ${drawTeamCount} teams`
            : draw
              ? `${drawNames.length} players in ${drawTeamCount} teams`
              : signUps
                ? `Up to ${maxTeams} teams`
                : `${teams.length} teams`}{" "}
          →{" "}
          <span className="text-fg tabular">
            {usesSignUpSettings ? "up to " : ""}
            {total} matches
          </span>
          . 3 points per win, no draws.
        </p>
      </Section>

      <Section number="04" title="Scorekeeper PIN">
        <Field
          label="4–8 digits"
          hint={
            drawOpen
              ? "Only the scorekeeper needs it: to manage the list, draw the teams, revert edits and reopen results. Players never do."
              : signUps
              ? "Only the scorekeeper needs it: to manage sign-ups, start the tournament, revert edits and reopen results. Players never do."
              : "Only the scorekeeper needs it, to revert edits and reopen results. Everyone can enter scores without it — the last one crowns the champions."
          }
          error={error("pin")}
          className="max-w-xs"
        >
          <Input
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
            inputMode="numeric"
            autoComplete="off"
            placeholder="••••"
            invalid={Boolean(error("pin"))}
            className="tracking-[0.4em] tabular"
          />
        </Field>
      </Section>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-fg/15 bg-bg/90 backdrop-blur transition-colors duration-300">
        <div className="container-site flex items-center justify-between gap-4 py-4">
          <p className={cn("min-w-0 t-small text-muted", !serverError && !(submitted && !valid) && "max-sm:hidden")}>
            {serverError ? (
              <span className="text-red">{serverError}</span>
            ) : submitted && !valid ? (
              <span className="text-red">Check the highlighted fields.</span>
            ) : drawOpen ? (
              <>
                Random teams · up to {maxPlayers} players
                {closesAt && !deadlinePast ? (
                  <span className="max-sm:hidden">
                    {" "}
                    · close <DeadlineText iso={closesAt} />
                  </span>
                ) : null}
                {drawNames.length ? ` · ${drawNames.length} listed` : ""}
              </>
            ) : draw ? (
              <>
                Random teams · {drawNames.length} players → {drawTeamCount} teams · {total} matches
              </>
            ) : signUps ? (
              <>
                Sign-ups for up to {maxTeams} teams
                {closesAt && !deadlinePast ? (
                  <span className="max-sm:hidden">
                    {" "}
                    · close <DeadlineText iso={closesAt} />
                  </span>
                ) : null}
                {teams.length ? ` · ${teams.length} added` : ""}
              </>
            ) : (
              <>
                {teams.length} teams · {total} matches · first to {targetScore}
                {openToOthers ? <span className="max-sm:hidden"> · others can join</span> : null}
              </>
            )}
          </p>
          <Button type="submit" size="lg" disabled={pending} className="shrink-0 max-sm:flex-1">
            {pending ? "Creating…" : usesSignUpSettings ? "Create & open sign-ups" : "Create & start playing"}
          </Button>
        </div>
      </div>
    </form>
  );
}

function Checkbox({
  checked,
  onChange,
  title,
  children,
  className,
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={cn("flex max-w-[56ch] cursor-pointer items-start gap-3", className)}>
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={cn(
          "mt-1 inline-flex size-5 shrink-0 items-center justify-center rounded-[3px] border transition-colors",
          "peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-fg",
          checked ? "border-inverse-bg bg-inverse-bg text-inverse-fg" : "border-fg/35 bg-bg",
        )}
      >
        {checked ? <Check size="0.8em" /> : null}
      </span>
      <span>
        <span className="block t-medium">{title}</span>
        <span className="mt-1 block t-small text-muted">{children}</span>
      </span>
    </label>
  );
}

function ModeOption({
  selected,
  onSelect,
  icon,
  title,
  badge,
  children,
}: {
  selected: boolean;
  onSelect: () => void;
  icon: ReactNode;
  title: string;
  badge?: string;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={selected}
      onClick={onSelect}
      className={cn(
        "group relative flex gap-4 rounded-xs border p-5 text-left transition-[border-color,background-color] duration-300",
        selected ? "border-fg bg-surface" : "border-fg/20 hover:border-fg/60",
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "mt-1 inline-flex size-5 shrink-0 items-center justify-center rounded-full border transition-colors duration-300",
          selected ? "border-fg" : "border-fg/35 group-hover:border-fg/60",
        )}
      >
        <span
          className={cn(
            "size-2.5 rounded-full bg-fg transition-transform duration-300",
            selected ? "scale-100" : "scale-0",
          )}
        />
      </span>
      <span className="min-w-0">
        <span className="flex flex-wrap items-center gap-2 t-large">
          <span className="text-muted">{icon}</span>
          {title}
          {badge ? (
            <span className="rounded-full bg-signal-green px-2 py-px t-small text-black">{badge}</span>
          ) : null}
        </span>
        <span className="mt-1.5 block t-regular text-muted">{children}</span>
      </span>
    </button>
  );
}

function Section({
  number,
  title,
  aside,
  children,
}: {
  number: string;
  title: string;
  aside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="hairline grid-site gap-y-6 py-10 md:py-14">
      <div className="col-span-12 md:col-span-3">
        <p className="kicker">{number}</p>
        <h2 className="t-xl">{title}</h2>
        {aside ? <p className="mt-2 t-small text-muted">{aside}</p> : null}
      </div>
      <div className="col-span-12 md:col-span-9">{children}</div>
    </section>
  );
}

function Segmented<T extends number>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { value: T; label: string }[];
}) {
  return (
    <fieldset>
      <legend className="kicker mb-3">{label}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={value === option.value}
            onClick={() => onChange(option.value)}
            className={cn(
              "h-11 rounded-full border px-5 t-medium transition-colors duration-300",
              value === option.value ? "border-fg bg-inverse-bg text-inverse-fg" : "border-fg/25 hover:border-fg",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
