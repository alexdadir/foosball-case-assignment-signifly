# Foosball Scoreboard — Strategy

Working document for the Signifly Senior Software Engineer case. It captures how we read the brief, the decisions we make, and why. It will later become the basis for the README, the decision log, and the presentation.

---

## 1. Reading the brief

**What the client asks for**

- An interactive scoreboard: a round-robin **results matrix** plus a **leaderboard** (rank, team, won, lost, points).
- **Up to 8 teams.** Teams must be easy to recognise, and their members' names easy to find.
- Shown mainly on **info-screens** (near the table and in the lunch area), but also on **phones**.
- **An admin can change results** and see the change reflected in the leaderboard.
- **Hard to manipulate**, because "the teams can get highly competitive".

**What they evaluate**

- That we understood the problem.
- That we can reason about our decisions.
- A prototype we would show to a client.
- Clean code and clever thinking.
- Ideally, **push updates to every open screen**.
- Code structured so it can **switch to a backend service** easily.
- That it feels **fast and smooth**.

**Out of scope:** user accounts and passwords, and a full back office.

### The insight that frames everything

The brief's own example data contradicts itself:

| Cell | Says | But the mirror cell says |
|---|---|---|
| Team A vs Team B | 4–10 | Team B vs Team A: **10–8** |
| Team A vs Team C | 0–10 | Team C vs Team A: **10–5** |
| Team B vs Team C | 6–10 | Team C vs Team B: **8–10** (opposite winner) |

The example leaderboard (C 2–0, A 1–1, B 0–2) also doesn't match either half of the matrix.

**This is exactly the client's problem** ("score sheets get lost and the losing teams will disagree"). On paper, each result is written twice, so the two copies can drift apart. Our answer:

> **Each match is stored once. The matrix, the leaderboard, and every other view are derived from that single record, so they can't contradict each other.**

We say this in the first minute of the presentation. It shows we read the brief closely and that the architecture follows from the problem.

The matrix has two valid readings:
- **Single round-robin:** each pair plays once, and the mirrored cells are a data-entry mistake.
- **Double round-robin:** each pair plays twice (a "home" and an "away" leg), and the row team is the home team.

We support both through a tournament setting, `legs: 1 | 2`. The default is 1: 8 teams means 28 matches, while a double round-robin means 56, which is a lot to fit into a few days. The rendering rule stays the same either way: **cell (row, col) shows the match from the row team's point of view.**

### Domain rules (our assumptions, shown in the UI)

- **First to 10 wins; there are no draws.** A valid score is `{winner: target, loser: 0..target-1}`. The target is configurable and defaults to 10.
- **Points:** 3 for a win, 0 for a loss. This matches the brief's example (2 wins = 6 points).
- **Tiebreakers, in order:** points → head-to-head → goal difference → goals scored → shared rank (shown as "=2"). The UI explains how a tie was broken.
- **Teams have 1–2 players** (singles or doubles). A player can't appear in two teams in the same tournament.
- **A team is its players until it picks a name.** The default name is the players' first names ("Alex & Signe"), or full names when first names would be ambiguous or clash with another team. Naming a team is optional, both when creating the tournament and later.

---

## 2. Who uses it, and where

| Persona | Context | Needs |
|---|---|---|
| **Spectator** | TV by the table or in the lunch area. Seen from 3–5 m away, no interaction, runs for days. | Who's leading, latest result, next match. Readable at a glance. Never stale. |
| **Player** | Phone, at the table right after a match, or on the go. | **Enter our score** in seconds. Fix it if we got it wrong. "Who do we play next, and when?" "Where do we stand?" |
| **Admin / scorekeeper** | Phone or laptop, now and then. | Keep an eye on edits and revert anything fishy. Set up and finish a tournament. |

---

## 3. Information architecture

| Route | Purpose |
|---|---|
| `/` | **The dashboard** of the tournament you looked at last (or the most active one). Not a landing page: the first screen is *report a score · your next match · standings*. |
| `/tournaments` | All tournaments, live and finished. Also one tap away from the tournament name (switcher). |
| `/t/new` | Create-tournament flow: name → teams (2–8) → format → generate fixtures → share links. |
| `/t/[slug]` | **The same dashboard** for a specific tournament (shareable link). Top: *you* (waiting for you, your next match) and *on the table*. Then standings and grid; mobile tabs: *Standings · Matches · Grid · Teams · History*. |
| `/t/[slug]/screen` | **Info-screen mode.** Dark theme, full screen, no chrome, everything visible without scrolling. |
| `/t/[slug]/admin` | **Admin console.** Score entry, corrections, teams, settings, audit history. Needs the tournament PIN. |
| `/t/[slug]/matches/[id]` | Deep link to a single match: result, history, and edits. |

### Info-screen layout (1080p and up, 8 teams, no scrolling)

```
┌──────────────────────────────────────────────────────────────────────┐
│ Signifly Autumn Cup                            ● Live   14:32       │
├────────────────────────────┬─────────────────────────────────────────┤
│ Standings                  │ Results                                 │
│ 1  ▲ [PP] Pixel Pushers 9  │      PP  MC  KB  ...                    │
│ 2    [MC] Merge Confl.  6  │ PP   ╲   10–4 —                         │
│ ...                        │ MC   4–10 ╲  10–7                       │
├────────────────────────────┴─────────────────────────────────────────┤
│ Latest  PP 10–4 MC · 2 min ago     Next up  KB vs LT     [QR] Follow │
└──────────────────────────────────────────────────────────────────────┘
```

**Specific to TV screens:**
- A 10-foot type scale.
- A 5% safe area for overscan.
- No hover states, and a hidden cursor.
- Screen Wake Lock.
- Automatic reconnection, with a visible "Reconnecting…" state and a "last updated" time.
- A quiet reload when a new version is deployed.
- A QR code that opens the phone view.

---

## 4. Key UX decisions

### The dashboard is the homepage

The first version opened on a marketing-style hero ("Settle it on the table") and a list of tournaments. Nobody visits a foosball scoreboard to read a tagline: they come right after a match, phone in hand. So the homepage *is* the dashboard, built around three jobs, in this order:

1. **Enter a score.** **Your next match** with a big **Enter score** button, right at the top.
2. **Find your next match.** The opponent, their players, and how many matches are ahead of yours on the table ("2 matches before yours").
3. **See the standings**, with your team highlighted.

"Who are you?" is a one-tap name pick from the roster, remembered on the phone (a cookie, so the server renders the personalised page on first paint, with no flash). It also prefills the name every score change is signed with. Watching without playing is a first-class choice. On phones, a sticky button keeps the next action in reach once the panel scrolls away.

### Score entry in two taps

Since the game is first to 10, the winner's score is always 10. Anyone only needs to enter **who won** and **the loser's goals**:

1. Your next match is pre-selected. You can pick any other match of yours.
2. **Tap the winning team.** Its score is set to 10.
3. **Tap the loser's score** on a 0–9 grid.
4. **Confirmation sheet:** "**Pixel Pushers win 10–7** against Merge Conflicts", in team colours, with the name it's signed with (prefilled) and a *Save* button. Changing an existing score also asks *what was wrong?* (*Wrong winner* / *Wrong goal count* / *Other*) and says that everyone will see the change.
5. A toast appears: "Result saved · **Undo**", with a 10-second countdown bar.

This makes invalid scores impossible to enter, rather than catching them afterwards. The confirmation states the winner in words, which catches swapped teams, the most common mistake.

### Matrix

- **Column headers** use team **monograms** (a coloured tile with 2–3 letters) so 8 columns fit. **Row headers** show the monogram plus the full name.
- **Cells** show scores from the row team's perspective. A win is high-contrast (inverted). A loss is grey. An unplayed match shows "—".
- **The diagonal** is a hairline hatch.
- **The next match's cell** gets a soft pulsing outline.
- **Hovering a cell** on desktop highlights its row and column, which makes a large matrix easy to read. **Clicking** opens the match detail, or score entry in the admin.
- **On mobile**, the matrix scrolls horizontally with a sticky first column. The Matches list is the main mobile view.

### Leaderboard

- **Desktop columns:** `# · Team (monogram, name, members) · P · W · L · GD · Pts · Form (last 5)`.
- **Mobile columns:** `# · Team · W · L · Pts`. Tapping a row expands its details.
- **The leader** gets an "In the lead" kicker label.
- **Rank movement arrows** (▲ / ▼) appear after each new result.
- **Shared ranks** show as "=2", with a tooltip explaining the tiebreaker.

### States and scenarios we design for

| Scenario | Handling |
|---|---|
| 2 to 8 teams | The matrix and screen layouts scale with the team count. We test 2, 3, 5 and 8. |
| No matches played yet | Every team shows at 0, ordered by seed, with "First up: A vs B". |
| Partly played | Standings use only played matches. P counts matches played. |
| Tied on points | Tiebreakers apply, the shared rank is shown, and the reason is explained. |
| Tournament finished | A champion state: a large typographic statement and a final table. **Results become read-only.** |
| Wrong result entered | Undo straight away. After that, anyone can change it, with a reason and a name. It's marked "Edited" and logged; the scorekeeper can revert it. |
| Two admins edit at once | Optimistic concurrency using a version number. The second admin sees "This result was just updated — review", never a silent overwrite. |
| Screen loses connection | A "Reconnecting…" indicator, polling as a fallback, and a full refresh once reconnected. |
| Long names, missing members | Names are truncated with the full name available on hover or in the detail view. A single player is a valid team. |
| A team is added or removed mid-tournament | Teams are **locked once the first result is in**. Before that, fixtures are regenerated. (This is a simplification we state openly.) |
| Accessibility | Colour is never the only identifier (monogram and name always appear). Table semantics, keyboard support, AA contrast, and `prefers-reduced-motion`. |

---

## 5. Score integrity without users or passwords

The brief asks that the UI doesn't make manipulation *too easy*. It doesn't ask for it to be impossible, and without accounts it can't be. Any rule built on *who* someone is ("only the other team can confirm", "only the reporter can edit") is theatre when anyone can pick any name. So the principle is:

> **Anyone can fix a score. Nobody can do it silently.**

Think of Wikipedia: open editing, a visible history, and easy reverts.

1. **Signed.** Every score change carries a name (prefilled from "Who are you?"). The server refuses unsigned changes.
2. **Explained.** Changing or removing a score needs a reason, picked from *Wrong winner* / *Wrong goal count* / *Other*. The server refuses a change without one.
3. **Visible.** "Edited" marks on the grid, the match list and the TV ("Result edited"). The TV stays short on purpose: who changed it and why is detail for the history on phones, not for a screen read from 3 metres.
4. **On the record.** An append-only public history: before, after, reason, name (with their team when the name is on a roster), time and a coarse device label.
5. **Reversible.** A 10-second undo for everyone. The scorekeeper (PIN) gets a feed of recent edits with a one-tap revert.
6. **Server-authoritative.** Every write is validated against the domain rules. Standings are always derived, never stored. Optimistic concurrency stops silent overwrites.
7. **Locked when finished.** Only the PIN can finish or reopen a tournament.

Cheating means changing a score, writing a reason, signing it, and watching "Result edited" appear on the office TV, with the scorekeeper one tap from putting it back. Not impossible, but not *easy*, and very public. The honest path stays two taps.

## 6. Architecture

### Principles

- **Ports and adapters.** The UI never knows where its data comes from.
- **A pure domain core.** Scheduling, validation, standings and the matrix are plain TypeScript functions, unit-tested, with no framework code.
- **One snapshot, many views.** The API returns one `TournamentSnapshot` (tournament, teams, matches, version). Every view is derived from it with the same pure functions, on both server and client.
- **Push "something changed", then refetch.** Real-time events only carry `{ tournamentId, version }`. The client then refetches the snapshot. This is simple, always consistent, and works with any transport.

### Two seams, so the backend can be swapped

```
 UI (React)                     ── features/*, ui/*
   │  TanStack Query hooks
   ▼
 TournamentClient (interface)   ── HTTP implementation → /api/... (REST contract)
 RealtimeTransport (interface)  ── Supabase Broadcast | SSE (local) | Polling (fallback)
   │
 ═══════ HTTP contract (Zod schemas in /contracts, shared) ═══════
   │
 Route handlers / Server actions
   ▼
 Use-cases (recordResult, correctResult, createTournament…)
   ▼
 TournamentRepository (interface) ── Drizzle/Postgres | In-memory (seeded)
 RealtimePublisher   (interface) ── Supabase Broadcast | in-process EventEmitter
```

**Seam 1 (the HTTP contract):** a separate backend, such as Laravel, .NET or Node, can implement the same REST contract and real-time event. The frontend then only needs a new base URL. The contract is typed with Zod and documented.

**Seam 2 (the repository):** within this app, storage can change from Postgres to anything else without affecting the use-cases.

**Zero-config mode:** without `DATABASE_URL`, the app runs on a seeded in-memory repository with SSE push. Reviewers can run `pnpm dev` and get a working, live-updating app on their machine. This also proves the seams are real.

### Real-time: decision

| Option | Verdict |
|---|---|
| **Supabase (Postgres + Realtime Broadcast)** | ✅ **Recommended.** A managed database plus WebSocket fan-out, with a generous free tier, deployable on Vercel. Only an "invalidate" signal goes through it, so we aren't locked in. |
| SSE from Next.js route handlers | ✅ Used locally. On serverless it needs a shared pub/sub to work across instances. |
| Pusher, Ably, Liveblocks | Adds another vendor without much benefit over Supabase. |
| Convex | Excellent developer experience, but couples the whole data layer to it, which undermines the "swappable backend" story. |
| Polling only | Satisfies "at least frequent updates" and is kept as the **fallback**, but doesn't give the instant feel we want. |

### Rendering

- Public pages are **server-rendered with the snapshot**, so they paint fast and work well on TVs.
- They then hydrate into client components, using TanStack Query with `initialData` and a real-time subscription.
- Mutations are optimistic, with rollback if they fail.

### Domain model (draft)

```ts
type Tournament = { id; slug; name; status: 'draft' | 'active' | 'finished';
  format: { targetScore: number; legs: 1 | 2; pointsForWin: number }; version: number }
type Team   = { id; tournamentId; name; shortName; color: TeamColor; members: string[]; seed: number }
type Match  = { id; tournamentId; homeTeamId; awayTeamId; leg: 1 | 2; round: number; order: number;
  result: { homeScore: number; awayScore: number; playedAt: string } | null; version: number }
type AuditEvent = { id; tournamentId; matchId; type: 'recorded' | 'corrected' | 'cleared';
  before: Result | null; after: Result | null; reason?: string; at: string; device: string }
```

**Pure domain functions:**
- `generateFixtures` uses the circle method, so no team plays two matches in a row where avoidable.
- `validateResult`
- `computeStandings`, including tiebreakers and form
- `buildMatrix`
- `getNextMatch`
- `diffStandings`, which produces the rank-movement arrows

### Stack

- **Next.js** (latest, App Router, React 19, TypeScript strict). This is the same stack signifly.com runs on.
- **Tailwind CSS v4**, which signifly.com also uses. Design tokens live in `@theme`.
- **Motion** (formerly Framer Motion) for layout and FLIP animations. Plain CSS for the rest.
- **TanStack Query** for the client cache and real-time invalidation.
- **Zod** for contracts and validation.
- **Drizzle ORM** on Postgres (Supabase).
- **Radix primitives** for accessible dialogs, tabs and tooltips.
- **Vitest** for the domain logic. A Playwright smoke test for score entry → standings update.
- **Vercel** for hosting. **GitHub** for code.

### Folder structure

```
src/
  app/                      # routes only — thin
    page.tsx                # tournament index
    t/new/…  t/[slug]/{page,screen,admin}/…  api/…
  domain/                   # pure TS: types, fixtures, validation, standings, matrix (+ *.test.ts)
  contracts/                # Zod schemas + DTOs shared by server & client
  server/
    repositories/           # interface + drizzle + memory
    realtime/               # publisher interface + supabase + in-process
    use-cases/              # recordResult, correctResult, createTournament…
    auth/                   # tournament PIN → signed cookie
  client/
    api/                    # TournamentClient interface + http impl
    realtime/               # transport interface + supabase / sse / polling
    hooks/                  # useTournament, useRecordResult…
  features/                 # leaderboard, matrix, matches, teams, score-entry, screen, admin, create
  ui/                       # design-system primitives
  styles/                   # tokens.css (@theme), globals
```

---

## 7. Design system (reverse-engineered from signifly.com)

We extracted these tokens from signifly.com's production CSS. The site is built with Next.js, Turbopack and Tailwind v4.

### Typography: one weight only

- **Typeface:** Aeonik Regular **at weight 400 only**. Headings are explicitly `font-weight: 400`. **Hierarchy comes from size and colour, never from weight.** This is the signature of their look, and we copy it strictly: no bold anywhere.
- **The font is licensed**, so we use a free stand-in with similar geometry. **Geist** is the first choice (OFL, available in `next/font`). We'll compare it visually against Inter Tight and General Sans. The font is a single `--font-sans` token, so switching to licensed Aeonik is a one-line change.
- **Fluid root size:** `:root { font-size: max(16px, min(22px, .9vw)) }`. Every rem value scales with the viewport. The screen route raises the upper limit for viewing at 10 feet.
- **Scale:**

| Token | Size / line-height (rem) |
|---|---|
| `p-small` (kicker) | .8125 / 1 |
| `p-regular` | .875 / 1.25 |
| `p-medium` | 1.0625 / 1.4375 |
| `p-large` | 1.25 / 1.5625 |
| `p-xl` | 1.5 / 2 |
| `h4` | 1.625 → 3 / 2 → 3.25 |
| `h3` | 2 / 2.375 |
| `h2` | 2.25 → 4 / 2.625 → 4.25 |
| `h1` | 3 → 6.5 / 3.5 → 7 |
| display | 9.625 |

- **Letter-spacing:** tight (−.025em) to tighter (−.05em) for display sizes.
- **Scores always use `tabular-nums`.**
- **Kicker pattern:** a small grey label (`p-small`, grey-4) above a large statement, for example "Don't just take our word for it". We use it for "In the lead", "Next up" and "Latest result".

### Colour: monochrome first, accents sparingly

| Token | Value | Use |
|---|---|---|
| `primary` | `#000000` | Text and lines (light theme); background (dark theme) |
| `secondary` | `#FFFFFF` | |
| `grey-2` / `grey-3` | `#F2F3F4` / `#EAECF0` | Surfaces, zebra rows |
| `grey-4` | `#696E76` (dark theme: `#979BA3`) | Secondary text |
| `dark-1…4` | `#1E1F21` `#34363A` `#454950` `#838383` | Dark surfaces; `dark-3` is the line colour in dark mode |
| `signal-green` | `#98FE00` | **Live**, success, leader |
| `dot-green` / `dot-yellow` | `#5EFF00` / `#FFCC00` | Status dots: live and pending |
| `pink` | `#FFDEF2` | Highlight behind emphasised text |
| `red-500` | `#FB2C36` | Destructive actions |

- **Themes** are driven by `--theme-bg`, `--theme-text` and `--theme-line`. **Light** is used on the web and phones. **Dark** is used on info-screens. The body background fades over .5s when the theme changes.
- **Team identity colours** use a separate set of 8 bright tones (signal green, yellow, orange, coral, pink, lavender, a nod to the turnip mascot in the brief, sky and mint). They're used only on monogram tiles, always with black text, so contrast holds in both themes and the rest of the UI stays monochrome.

### Layout

- A **12-column grid** with a `.625rem` row gap and `1.5rem` column gap.
- Container max width of **90rem**.
- Gutters of **1rem / 2.5rem / 3rem** (mobile / tablet / desktop).
- Breakpoints at 48rem, 62rem, 75rem and 87.5rem.
- **1px hairlines** separate everything. There are no shadows or cards.
- Corners are nearly square (`radius-xs` .125rem). **Buttons are full pills** (black fill, white text, opacity .8 on hover, 300ms).

### Motion (based on their CSS)

| Pattern | Source on signifly.com | Our use |
|---|---|---|
| **Hairline draw-in.** `scaleX(0→1)`, 1s `cubic-bezier(.27,.53,.29,.69)`, .3s delay, when in view. | `.line--top` | Leaderboard and matrix row dividers draw in with a stagger on first load. |
| **Hover line.** The underline grows from the edge, `background-size 0→100% 1px`, .35s ease-in-out. | `.hover-line` | Links, team names, tabs. |
| **Sheet / dialog in.** .45s `cubic-bezier(.22,1,.36,1)`. | `.ai-studio-sheet` | Score-entry sheet, match detail, team detail. |
| **Springy reveal.** 1s `cubic-bezier(.27,1.17,.91,.98)`. | `.img-reveal` | Champion statement, number reveals. |
| **Halo pulse.** 2.4s, opacity and scale. | `animate-halo-pulse` | "● Live" indicator, next-match cell. |
| **Flash.** Opacity 0→1→0. | `@keyframes flash` | A matrix cell or row flashes when a new result arrives. |
| **Blur fade-in.** `translateY(-10px)` → 0. | `blurFadeIn` | Toasts, "latest result" ticker. |
| **Floating display statement.** | `display-statement-float` | Champion screen. |

**Animations that are ours:**
- **FLIP row reordering** when the standings change.
- **Odometer roll** on changing points and scores.
- **Rank-movement arrows.**
- **Score-entry tap feedback.**

All motion stays under 500ms for interactions (except reveals), and everything respects `prefers-reduced-motion`.

### Voice

Short, confident and a little playful, like their "Shiny objects given to us" and "Don't just take our word for it". Examples for us: "Bragging rights", "Next up", "Settle it on the table", "Edited · view history".

---

## 8. Scope (MoSCoW)

**Must**
- Domain core with tests.
- Public view: standings, matrix and matches, responsive.
- Info-screen mode.
- Score entry for everyone, signed; edits need a reason, are marked and can be reverted; undo.
- Audit log.
- Real-time push.
- Design system.
- Deployed demo with seed data.

**Should**
- Create-tournament flow (2–8 teams).
- Team detail.
- Tiebreaker explanations.
- Champion state.
- QR code on the screen view.
- Concurrency check.
- "Edited" markers.
- Rank-movement arrows.

**Could**
- Double round-robin as a visible setting.
- All-time player stats and an Elo rating across tournaments.
- PWA / kiosk mode.
- Slack notifications.
- Sound on goal or result.

**Won't**
- User accounts or OAuth.
- A full back office.

---

## 9. Demo and presentation plan

- **Seed data:**
  - *Signifly Autumn Cup*: 8 teams, about 60% played, with a tie on points to show the tiebreakers.
  - *Friday Bar Showdown*: the brief's 3 teams, for a live demo from scratch.
  - A finished tournament, to show the champion state.
- **The live moment:** the screen view runs on the big display. I scan the QR code with my phone, pick my name, and enter "Team B wins 10–6". The TV row reorders, the cell flashes, and the ticker updates in under a second. Then I "fix" it from a second phone: it asks for a reason and a name, the TV says "Result edited", and the history shows who and why.
- **Presentation outline:**
  1. The inconsistent paper example.
  2. Personas and contexts.
  3. Integrity principles.
  4. Architecture and the two seams.
  5. Design-system extraction.
  6. Demo.
  7. Trade-offs and next steps.
- **Deliverables:**
  - GitHub repo with a README covering setup, architecture and decisions.
  - Vercel demo URL.
  - A PDF summarising the decisions.

---

## 10. Iteration 2: open, but never silent (decision log)

Feedback on version 1: the homepage read like a website (title and subtitle), not a tool. Only the admin could enter scores, and the core actions weren't easy to reach.

| Decision | Why |
|---|---|
| The homepage renders the dashboard of your last-viewed tournament | The first screen should do the job: enter a score, see your next match, see the standings. The tournament list moved to `/tournaments` and a switcher. |
| Players pick their name, with no login | It costs one tap, personalises everything and prefills the signature. It's not security, and we don't present it as security. |
| Team names are optional; teams start as "Alex & Signe" | Nobody has to invent a name to get going, and a default made of names is the most recognisable one in an office. Naming the team is offered once, right after you pick your name, and never forced. |
| Anyone can enter and fix scores | The people at the table know the score. A single scorekeeper doesn't scale and becomes a queue. |
| Every change is signed; fixes need a reason | Accountability instead of permission: you can do it, but you have to own it. A picked reason is one tap and makes the history readable. |
| "Edited" everywhere, details only in the history | The TV shows *that* something changed, not who or why. That's enough to prompt a look without turning the screen into a log. |
| The scorekeeper oversees instead of typing | A feed of recent edits with a one-tap revert; finishing locks everything. |
| The footer was removed | It carried no user value (storage and realtime mode belong in the README). |

**What we tried and dropped:**
- **Both teams confirm each result**, with disputes going to the scorekeeper. It adds a step to every match. Without auth, a "confirmation" only proves someone tapped a button under the other team's name.
- **A correction window** (fix within 15 minutes, then lock). It's one more rule to explain, and it doesn't add real proof either.

The simplest model that is honest about having no identity won.

---

## 11. Iteration 3: teams sign themselves up (decision log)

Feedback: entering every team and player by hand is the scorekeeper's least favourite job, and it gets names wrong. Let the scorekeeper create the tournament and share it, so colleagues sign their own teams up, with an optional deadline. Keep manual entry.

| Decision | Why |
|---|---|
| A **`registration` phase** before `active`: teams join, no fixtures exist yet | A round-robin's fixtures depend on the whole team list. Drawing them once, at the start, beats regenerating them on every sign-up, and no score can be entered against a list that's still changing. |
| **Starting draws the fixtures**; going back to sign-ups is allowed **until the first score** | Makes "Start" a safe button. It matches the existing rule that teams lock once a result is in, so no result is ever thrown away. |
| **Deadline and spots are optional**, and checked on every request | No cron or background job: "is it open?" is a pure function of the deadline, the spots and the clock (`signUpState`). The scorekeeper can still add a late team, close early or reopen. |
| **The browser you signed up from is the key** to your entry (a signed, httpOnly cookie); the scorekeeper can manage every team | Without accounts, this is the only honest ownership there is. Unlike scores, a withdrawn team simply disappears, so "anyone can change it" would be too destructive here. |
| Every sign-up, change and withdrawal is **in the public history** | Same principle as scores: never silent. The console and the TV show each team as it arrives, so a fake sign-up is spotted, and removed, in one tap. |
| **Optimistic concurrency with retry** on every roster change | Five people signing up in the same minute all get in (the use-case re-reads and re-validates on a version conflict), yet the last spot can never be given out twice. Starting the tournament deliberately does *not* retry: the scorekeeper never starts on a team list they haven't seen. |
| Conflicts are **caught while typing** (`rosterConflicts`, shared by the form and the server) | "Signe Mølgaard is already in, on Alex & Signe" is the most common sign-up mistake, when both teammates sign the team up. Colour clashes are resolved quietly instead: colours are cosmetic. |
| **One address per tournament, whatever the phase** | `/t/<slug>` and the shared `/t/<slug>/join` show the sign-up page during sign-ups and the dashboard after. The page switches live on start, and the sign-up already answered "Who are you?", so a phone left open lands on its own first match. The TV does the same: sign-up poster first, then the scoreboard. |
| Sign-ups are the **default** when creating; "I'll enter the teams" is one tap away | It's the easier path for the scorekeeper and makes names right by construction. Known teams can still be added up front, and they take a spot each. |

**Seams kept intact:** sign-ups are new REST endpoints in the Zod contract (`/registrations`, `/registration`) and new repository operations (`addTeam`, `updateTeam`, `removeTeam`, `updateRegistration`, `changePhase`), implemented for both Postgres and the in-memory store. One migration adds two nullable columns.

## 12. Iteration 4: joining while it's played (decision log)

Feedback: at work, tournaments start spontaneously. A few colleagues want to play now, while others should still be able to join. Locking the team list at the first score made that impossible, even for the scorekeeper.

| Decision | Why |
|---|---|
| **Sign-ups stay open after the start**, until the deadline, the last spot, the scorekeeper closing them, or the final score | One rule for "can I join?" in every phase (`signUpState`); the phase only decides whether fixtures exist yet. This supersedes "going back to sign-ups until the first score" (iteration 3), which is gone: nothing needs redrawing any more. |
| A late team gets **one fixture against every team, woven into the queue** (`addLateFixtures`) | A round-robin stays a round-robin, and no result is ever touched, so joining needs no confirmation. The match up next stays next, played matches keep their numbers, and the newcomer's games are spread out so nobody plays twice in a row when it can be avoided. |
| **The scorekeeper can always add a team** before the finish, up to the 8 the grid fits; the spots grow to fit | Closing sign-ups or a full house stops players, never the person running the table. |
| Creating offers **"Start playing now"** with **"Others can join while you play"** on by default | The spontaneous case in one screen: enter who's here, play, share the link. Unticked, only the scorekeeper adds teams. |
| Once play has started, **changing or withdrawing an entry is the scorekeeper's job** | A team's own browser can still rename it; removal goes through the existing "Remove team" flow, which previews and voids its results. |

**Seams kept intact:** no new endpoint or migration. `addTeam` optionally carries the newcomer's fixtures and the new play order (and the grown spots); `POST /api/tournaments` takes an optional `startNow`.

