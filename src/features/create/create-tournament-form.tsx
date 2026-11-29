"use client";

import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent, type ReactNode } from "react";
import { tournamentClient } from "@/client/api/tournament-client";
import { CreateTournamentSchema, MAX_TEAMS, MIN_TEAMS, type CreateTournamentInput } from "@/contracts";
import {
  TEAM_COLORS,
  colorForIndex,
  defaultTeamName,
  matchCount,
  resolveTeamNames,
  uniqueShortNames,
  type TeamColor,
} from "@/domain";
import { Button } from "@/ui/button";
import { cn } from "@/ui/cn";
import { Field, Input } from "@/ui/field";
import { Close, Plus } from "@/ui/icons";
import { Monogram } from "@/ui/monogram";

type TeamDraft = { key: number; name: string; player1: string; player2: string; color: TeamColor };

const emptyTeam = (key: number): TeamDraft => ({ key, name: "", player1: "", player2: "", color: colorForIndex(key) });

export function CreateTournamentForm() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [name, setName] = useState("");
  const [teams, setTeams] = useState<TeamDraft[]>(() => [0, 1, 2, 3].map(emptyTeam));
  const [nextKey, setNextKey] = useState(4);
  const [targetScore, setTargetScore] = useState(10);
  const [legs, setLegs] = useState<1 | 2>(1);
  const [pin, setPin] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  const input: CreateTournamentInput = {
    name,
    pin,
    format: { targetScore, legs },
    teams: teams.map((t) => ({
      name: t.name,
      color: t.color,
      members: [t.player1, t.player2].map((p) => p.trim()).filter(Boolean),
    })),
  };
  const parsed = CreateTournamentSchema.safeParse(input);
  const errors = new Map<string, string>();
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".");
      if (!errors.has(key)) errors.set(key, issue.message);
    }
  }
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

  function addTeam() {
    if (teams.length >= MAX_TEAMS) return;
    const used = new Set(teams.map((t) => t.color));
    const color = TEAM_COLORS.find((c) => !used.has(c)) ?? colorForIndex(nextKey);
    setTeams((all) => [...all, { ...emptyTeam(nextKey), color }]);
    setNextKey((k) => k + 1);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setServerError(null);
    if (!parsed.success) {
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
      router.push(`/t/${slug}/admin`);
    } catch (e) {
      setServerError(e instanceof Error ? e.message : "Could not create the tournament.");
      setPending(false);
    }
  }

  const total = matchCount(teams.length, legs);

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
          <>
            {teams.length} of {MAX_TEAMS} · tap a tile to change its colour.
            <br />
            Just add the players — team names are optional and default to &ldquo;Alex &amp; Signe&rdquo;.
          </>
        }
      >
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
                  transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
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
                      disabled={teams.length <= MIN_TEAMS}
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
        <Button variant="outline" onClick={addTeam} disabled={teams.length >= MAX_TEAMS} className="mt-6">
          <Plus /> Add team
        </Button>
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
          {teams.length} teams → <span className="text-fg tabular">{total} matches</span>. 3 points per win, no draws.
        </p>
      </Section>

      <Section number="04" title="Scorekeeper PIN">
        <Field
          label="4–8 digits"
          hint="Only the scorekeeper needs it, to revert edits and finish the tournament. Everyone can enter scores without it."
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
          <p className="t-small text-muted">
            {serverError ? (
              <span className="text-red">{serverError}</span>
            ) : submitted && !parsed.success ? (
              <span className="text-red">Check the highlighted fields.</span>
            ) : (
              <>
                {teams.length} teams · {total} matches · first to {targetScore}
              </>
            )}
          </p>
          <Button type="submit" size="lg" disabled={pending}>
            {pending ? "Creating…" : "Create tournament"}
          </Button>
        </div>
      </div>
    </form>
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
