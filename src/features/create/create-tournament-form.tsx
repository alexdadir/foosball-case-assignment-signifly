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
import { Check, Close, Plus, Shuffle, Users } from "@/ui/icons";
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
 * How teams are made. Fixed teams: the scorekeeper enters the teams they
 * know, shares a link so teams sign themselves up, or both. Random teams:
 * drawn from a list of single players that the scorekeeper types in and/or
 * that fills up through a shared link.
 */
type Mode = "teams" | "draw";
/** Fixed teams, with two or more entered and the link open: play now (others join mid-play), or sign-ups first. */
type StartWhen = "now" | "wait";

const emptyTeam = (key: number): TeamDraft => ({ key, name: "", player1: "", player2: "", color: colorForIndex(key) });
const isBlank = (t: TeamDraft) => !t.name.trim() && !t.player1.trim() && !t.player2.trim();
const SPRING = { duration: 0.35, ease: [0.22, 1, 0.36, 1] } as const;

export function CreateTournamentForm() {
  const router = useRouter();
  const toast = useToast();
  const formRef = useRef<HTMLFormElement>(null);
  const [name, setName] = useState("");
  const [mode, setMode] = useState<Mode>("teams");
  const [closesAt, setClosesAt] = useState<string | null>(null);
  const [spotsSetting, setSpots] = useState(MAX_TEAMS);
  const [openToOthers, setOpenToOthers] = useState(true);
  const [startWhen, setStartWhen] = useState<StartWhen>("now");
  // Two empty rows to type into; rows left empty are skipped, so they never block "just share a link".
  const [teams, setTeams] = useState<TeamDraft[]>(() => Array.from({ length: MIN_TEAMS }, (_, i) => emptyTeam(i)));
  const [nextKey, setNextKey] = useState(MIN_TEAMS);
  // The row just added with "Add team": its first field takes focus.
  const [focusKey, setFocusKey] = useState<number | null>(null);
  const [targetScore, setTargetScore] = useState(10);
  const [legs, setLegs] = useState<1 | 2>(1);
  const [pin, setPin] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  // Random teams: the names so far, whether others add theirs through a link, and how many fit.
  const [drawNames, setDrawNames] = useState<string[]>([]);
  const [drawSignUps, setDrawSignUps] = useState(true);
  const [playerSpotsSetting, setMaxPlayers] = useState(MAX_PLAYERS);
  // Never fewer spots than names already listed.
  const playerSpotsMin = Math.max(MIN_TEAMS, drawnTeamCount(drawNames.length)) * PLAYERS_PER_TEAM;
  const maxPlayers = Math.max(playerSpotsSetting, playerSpotsMin);

  const draw = mode === "draw";
  const drawOpen = draw && drawSignUps;
  const drawPlayers = useMemo(() => drawNames.map((n) => ({ id: n, name: n })), [drawNames]);
  // Drawing right here only when nobody else signs up: otherwise the draw happens once everyone's in.
  const preview = useDraw(drawPlayers, draw && !drawSignUps && drawNames.length >= MIN_DRAW_PLAYERS);

  // Fixed teams: only rows with something typed in count.
  const filled = teams.filter((t) => !isBlank(t));
  const filledIndex = new Map(filled.map((t, i) => [t.key, i]));
  // Spots never block a team typed in here: they grow to fit.
  const maxTeams = Math.max(spotsSetting, filled.length, MIN_TEAMS);
  const spotsLeft = maxTeams - filled.length;
  const canStart = filled.length >= MIN_TEAMS;
  // Without the link every team is entered here, so play starts now. With it, play
  // starts as soon as two teams are in, unless the scorekeeper waits for sign-ups.
  const teamsStartNow = !openToOthers || (canStart && startWhen === "now");
  const linkOn = draw ? drawSignUps : openToOthers;
  const startsNow = draw ? !drawSignUps : teamsStartNow;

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
          teams: filled.map((t) => ({
            name: t.name,
            color: t.color,
            members: [t.player1, t.player2].map((p) => p.trim()).filter(Boolean),
          })),
          registration: openToOthers ? { closesAt, maxTeams, entry: "teams" } : null,
          startNow: teamsStartNow,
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
  const deadlinePast = linkOn && closesAt !== null && isPast(closesAt, new Date());
  if (deadlinePast) errors.set("registration.closesAt", "That time has passed. Pick one in the future.");
  const valid = parsed.success && !deadlinePast && !errors.has("players");
  const error = (path: string) => (submitted ? errors.get(path) : undefined);
  // What each team will be called: its chosen name, or its players' names.
  const resolvedNames = resolveTeamNames(input.teams);
  const shortNames = uniqueShortNames(resolvedNames.map((n) => n || "?"));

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

  function addTeam() {
    addTeams(1);
    setFocusKey(nextKey);
  }

  function chooseLink(open: boolean) {
    setOpenToOthers(open);
    // Without a link every team is entered here: make room for at least two.
    if (!open && teams.length < MIN_TEAMS) addTeams(MIN_TEAMS - teams.length);
  }

  function chooseMode(next: Mode) {
    if (next === mode) return;
    setMode(next);
    setFocusKey(null);
    // Names already typed into teams carry over to the list for the draw.
    if (next === "draw" && drawNames.length === 0) {
      const known = teams.flatMap((t) => [t.player1, t.player2]).map((p) => p.trim()).filter(Boolean);
      setDrawNames([...new Map(known.map((n) => [n.toLowerCase(), n])).values()].slice(0, MAX_PLAYERS));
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
      else if (!teamsStartNow) toast.show({ message: "Sign-ups are open. Share the link and watch the teams roll in." });
      else if (openToOthers && spotsLeft > 0) {
        toast.show({ message: "Game on. Share the link: others can join while you play." });
      }
      router.push(`/t/${slug}/admin`);
    } catch (e) {
      setServerError(e instanceof Error ? e.message : "Could not create the tournament.");
      setPending(false);
    }
  }

  const drawTeamCount = drawOpen ? maxPlayers / PLAYERS_PER_TEAM : preview.teams.length;
  const total = matchCount(draw ? drawTeamCount : teamsStartNow ? filled.length : maxTeams, legs);
  const teamsError = error("teams");
  const playersError = error("players") ?? error("players.0");
  const matchesText = (n: number) => `${n} ${n === 1 ? "match" : "matches"}`;
  const matches = (n: number) => <span className="text-fg tabular">{matchesText(n)}</span>;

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
          ) : (
            <>
              Add the teams who are here, share a link so others sign up, or both. Tap a tile to change its colour.
              <br />
              Team names are optional and default to &ldquo;Alex &amp; Signe&rdquo;.
            </>
          )
        }
      >
        <div role="radiogroup" aria-label="How teams are made" className="grid gap-3 md:grid-cols-2">
          <ModeOption selected={!draw} onSelect={() => chooseMode("teams")} icon={<Users size={20} />} title="Fixed teams">
            Add the teams you know, share a sign-up link, or both.
          </ModeOption>
          <ModeOption
            selected={draw}
            onSelect={() => chooseMode("draw")}
            icon={<Shuffle size={20} />}
            title="Random teams"
          >
            List single players or share a link. Teams of two are drawn at random.
          </ModeOption>
        </div>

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
                        <DeadlinePicker
                          value={closesAt}
                          onChange={setClosesAt}
                          error={error("registration.closesAt")}
                          noDeadline="Open until you draw the teams."
                        />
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
          <div className="mt-10">
            <div className="mb-2">
              <p className="t-medium">Who&apos;s playing?</p>
              <p className="t-small text-muted">
                {openToOthers
                  ? "Add the teams you know. Empty rows are skipped, so you can leave it all to the link."
                  : "Add every team that's playing. Only you can add teams later."}
              </p>
            </div>
            <ul>
              <AnimatePresence initial={false}>
                {teams.map((team, i) => {
                  // Errors point at the teams sent, which skip empty rows.
                  const sent = filledIndex.get(team.key);
                  const teamError = (path: string) => (sent === undefined ? undefined : error(`teams.${sent}.${path}`));
                  const p1Error = teamError("members") ?? teamError("members.0");
                  const p2Error = teamError("members.1");
                  const nameError = teamError("name");
                  const resolved = sent === undefined ? "" : resolvedNames[sent];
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
                              name: resolved,
                              shortName: resolved && sent !== undefined ? shortNames[sent] : String(i + 1),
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
                            autoFocus={team.key === focusKey}
                          />
                        </Field>
                        <button
                          type="button"
                          onClick={() => setTeams((all) => all.filter((t) => t.key !== team.key))}
                          disabled={!openToOthers && teams.length <= MIN_TEAMS}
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
            <Button variant="outline" onClick={addTeam} disabled={teams.length >= MAX_TEAMS} className="mt-6">
              <Plus /> {teams.length === 0 ? "Add a team" : "Add team"}
            </Button>

            <Checkbox
              checked={openToOthers}
              onChange={chooseLink}
              title="Others can sign up with a link"
              className="mt-10"
            >
              Share the link and teams sign themselves up, before or during play. A team that joins later plays
              everyone, and its matches slot into the queue. Unticked, only you can add teams.
            </Checkbox>

            <AnimatePresence initial={false}>
              {openToOthers ? (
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
                        min={Math.max(MIN_TEAMS, filled.length)}
                        max={MAX_TEAMS}
                        onChange={setSpots}
                      />
                      <p className="mt-3 t-small text-muted">
                        {error("registration.maxTeams") ??
                          (filled.length === 0
                            ? `Up to ${MAX_TEAMS} teams fit the grid.`
                            : spotsLeft > 0
                              ? `${filled.length} added above, ${spotsLeft} left for sign-ups.`
                              : maxTeams < MAX_TEAMS
                                ? "The teams above fill every spot. Add one to let others in."
                                : `The teams above fill all ${MAX_TEAMS} spots.`)}
                      </p>
                    </fieldset>
                  </div>

                  <AnimatePresence initial={false}>
                    {canStart ? (
                      <motion.div
                        key="start-when"
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        transition={SPRING}
                        className="overflow-hidden"
                      >
                        <div className="pt-10">
                          <Segmented
                            label="When play starts"
                            value={startWhen}
                            onChange={setStartWhen}
                            options={[
                              { value: "now", label: "Start right away" },
                              { value: "wait", label: "Wait for sign-ups" },
                            ]}
                          />
                          <p className="mt-3 max-w-[56ch] t-small text-muted">
                            {startWhen === "now"
                              ? `The matches for your ${filled.length} teams are drawn now. Teams that sign up later slot into the queue.`
                              : "Teams keep signing up first. You start the tournament from the scorekeeper page once everyone's in."}
                          </p>
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>
                </motion.div>
              ) : null}
            </AnimatePresence>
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
          {drawOpen ? (
            <>
              Up to {maxPlayers} players in {drawTeamCount} teams → up to {matches(total)}
            </>
          ) : draw ? (
            <>
              {drawNames.length} players in {drawTeamCount} teams → {matches(total)}
            </>
          ) : !teamsStartNow ? (
            <>
              Up to {maxTeams} teams → up to {matches(total)}
            </>
          ) : openToOthers && spotsLeft > 0 ? (
            <>
              {filled.length} teams → {matches(total)} now, up to {matches(matchCount(maxTeams, legs))} with{" "}
              {maxTeams} teams
            </>
          ) : (
            <>
              {filled.length} teams → {matches(total)}
            </>
          )}
          . 3 points per win, no draws.
        </p>
      </Section>

      <Section number="04" title="Scorekeeper PIN">
        <Field
          label="4–8 digits"
          hint={
            drawOpen
              ? "Only the scorekeeper needs it: to manage the list, draw the teams, revert edits and reopen results. Players never do."
              : !startsNow
                ? "Only the scorekeeper needs it: to manage sign-ups, start the tournament, revert edits and reopen results. Players never do."
                : linkOn
                  ? "Only the scorekeeper needs it: to manage sign-ups, revert edits and reopen results. Everyone can enter scores without it — the last one crowns the champions."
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
                Random teams · {drawNames.length} players → {drawTeamCount} teams · {matchesText(total)}
              </>
            ) : !teamsStartNow ? (
              <>
                Sign-ups for up to {maxTeams} teams
                {closesAt && !deadlinePast ? (
                  <span className="max-sm:hidden">
                    {" "}
                    · close <DeadlineText iso={closesAt} />
                  </span>
                ) : null}
                {filled.length ? ` · ${filled.length} added` : ""}
                {filled.length === 1 ? <span className="max-sm:hidden"> · add one more to start now</span> : null}
              </>
            ) : !canStart ? (
              <>Add two teams to start playing</>
            ) : (
              <>
                {filled.length} teams · {matchesText(total)} · first to {targetScore}
                {openToOthers ? (
                  <span className="max-sm:hidden">
                    {" "}
                    · {spotsLeft > 0 ? "others can join" : `all ${maxTeams} spots filled`}
                  </span>
                ) : null}
              </>
            )}
          </p>
          <Button type="submit" size="lg" disabled={pending} className="shrink-0 max-sm:flex-1">
            {pending ? "Creating…" : startsNow ? "Create & start playing" : "Create & open sign-ups"}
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
  children,
}: {
  selected: boolean;
  onSelect: () => void;
  icon: ReactNode;
  title: string;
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

function Segmented<T extends number | string>({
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
