# Signifly Foosball

A live scoreboard for the office foosball league. Players enter scores from their phone in two taps, and every open screen updates the moment a result lands: a round-robin results grid, a leaderboard that sorts itself, and an info-screen mode for the TVs. Anyone can fix a score, but never silently.

> Case assignment for the Senior Software Engineer role at Signifly.
> Planning notes and the full reasoning behind each decision are in [`docs/STRATEGY.md`](docs/STRATEGY.md).

---

## The idea in one sentence

The brief's own paper example contradicts itself: Team A vs Team B is **4–10** in one cell but **10–8** in the mirrored cell, and the leaderboard matches neither. So the core design decision is:

> **Every match is stored once. The matrix, the leaderboard and every other view are derived from that one record, so they can't disagree.**

## Try it

```bash
pnpm install
pnpm dev
```

Open http://localhost:3000. No setup is needed: without a database the app runs on seeded in-memory data, with live updates over Server-Sent Events.

| Page | What to look at |
|---|---|
| `/` | **The dashboard** for the tournament you looked at last (the most active one on a first visit): pick your name, then enter a score, see your next match and the standings |
| `/t/autumn-cup-2026` | 8 teams, 17 of 28 played, a four-way tie on points (hover the rank to see how it was broken), one edited result (yellow dot) |
| `/t/autumn-cup-2026/admin` | Scorekeeper mode. **Demo PIN: `1234`**. Recent edits with one-tap revert, finish the tournament |
| `/t/autumn-cup-2026/screen` | Info-screen mode for the TVs. Open it next to the dashboard. |
| `/t/friday-bar-showdown` | The brief's 3 teams with nothing played yet: the empty state |
| `/t/summer-slam-2026` | A finished tournament, with champions shown and results locked |
| `/tournaments` | Every tournament, live and finished (also one tap away from the tournament name) |
| `/t/new` | Create a tournament with 2–8 teams |

**The demo moment:** put `/screen` on a big display. On your phone, scan the QR code, pick your name and enter a score. On the TV:
- a banner announces the result,
- the cell flashes,
- rows slide to their new ranks,
- points roll to their new values.

Then change the score from another phone: it asks for a reason and a name, the TV says "Result edited", and the who and why appear in the match history.

## Features

### Players (phone)
The dashboard is built around the three things a player comes for: **enter a score, find their next match, see the standings.**
- **"Who are you?"** Pick your name from the roster. There's no account or password; it just personalises the page, prefills your name when you enter a score, and is remembered on that phone.
- **Team names are optional.** A team goes by its players' first names ("Alex & Signe", monogram "AS") until it picks a name. Picking your name offers a team name as an optional second step, and **Rename** on the dashboard changes it later. Renames are signed and logged like score changes.
- **Your next match:** the opponent, how many matches are ahead of yours on the table, and a big **Enter score** button. If you played out of order, you can enter any of your other matches.
- **Two-tap entry.** Since it's first to 10, you tap the winner, then the loser's goals. Impossible scores (10–10, 7–3) can't be entered. The confirmation names the winner in words, which catches swapped teams.
- **Fixing a score** works the same way, plus a reason (*Wrong winner*, *Wrong goal count* or *Other*) and your name. Entered on the wrong match? Remove it, with your name.
- **Your team is highlighted** in the standings. On phones, a sticky button keeps the next action in reach once you scroll down.
- **Several tournaments at once:** tap the tournament name to switch.

### Spectators (TV and phone)
- **Leaderboard:**
  - Columns: P, W, L, GD, points and the last five results.
  - Arrows show how ranks moved since the last result.
  - Shared ranks show as "=2", with the tiebreak explained on hover.
  - The leader is marked.
- **Results grid** (as in the brief):
  - Each cell shows the row team's score first. Wins are filled.
  - A yellow dot marks an edited score.
  - The next match pulses. Hovering a cell highlights its row and column.
- **Matches list:** upcoming matches in play order, then played matches newest first, with "Edited" where it applies.
- **Match details:** the score and the match's full history: who entered it, who changed it, from what and why.
- **Team details:** players and every match the team has played or has left.
- **Public history:** every change, with name, team, device and reason.
- **Screen mode:**
  - Dark theme, readable from 3–5 metres, no scrolling.
  - Clock, connection status and "Next up" / "Latest result" bars.
  - A QR code that takes players straight to entering a score.
  - A banner when a score lands, or "Result edited" when one changes. The TV never shows names or reasons; those live in the history on phones.
  - Keeps the TV awake (Screen Wake Lock), hides the cursor and reconnects automatically (and resyncs on every reconnect).

### Scorekeeper
- **Oversight, not typing:** a feed of recent edits (what changed, from what, why, by whom), each with a one-tap **Revert** on the latest change to a match.
- **10-second undo** after every save, for everyone.
- **Finish tournament** locks every result. It can be reopened, and that is logged too.
- **Create a tournament** with 2–8 teams, one or two players each, and a colour per team. Team names are optional: a blank one becomes the players' names, shown as you type. Choose the target score and whether each pair plays once or twice (home and away).

## Keeping scores honest without user accounts

The brief rules out users and passwords, but asks that the UI doesn't make manipulating scores *too easy*. Without logins, any rule that depends on *who* someone is, such as "only the other team can confirm", is theatre: anyone can pick any name. So we don't pretend. We rely on the one thing that works among colleagues:

> **Anyone can fix a score. Nobody can do it silently.**

1. **Every change is signed.** Entering a score needs a name (prefilled from "Who are you?"). The server refuses unsigned changes.
2. **Changing or removing a score needs a reason.** You pick *Wrong winner*, *Wrong goal count* or *Other* (a few words). The server refuses a change without one. The last step says plainly: *"Everyone will see this change, with your name and reason."*
3. **Every change is visible.** The score is marked **Edited** on the grid, in the match list and on the TV ("Result edited"). The full story (was 10–7, now 7–10, by Freja, "Wrong winner", iPhone · Safari) is in the public, append-only history.
4. **Every change is reversible.** Anyone gets a 10-second undo. The scorekeeper (PIN) sees every edit as it happens and can revert it in one tap.
5. **The server is the authority.**
   - Every write is validated against the foosball rules, so impossible scores can't be saved.
   - Clients never send standings; they are always calculated from the stored results.
   - Optimistic concurrency: if two people change the same match at once, the second gets "this was just changed" instead of silently overwriting.
6. **Finished tournaments are locked.** Only the scorekeeper's PIN can finish or reopen. The PIN is hashed with scrypt, swapped for a signed httpOnly cookie, and repeated wrong guesses are rate-limited.
7. **Supabase specifics:**
   - Row Level Security is on with no policies, so the public anon key can't touch the tables.
   - Live-update messages carry only `{ slug, version }`. A spoofed message can at most trigger a harmless refetch.

**Why that's enough.** To cheat, you'd have to change a score, give a reason, sign it with a name, and watch "Result edited" appear on the office TV, while the scorekeeper can put it back in one tap. That's not *impossible*, but it's far from *easy*, and it's a public act. The honest path stays two taps. We tried stricter models (both teams confirm, correction windows, locks). They added friction to every match without adding real proof, because there are no accounts.

## Architecture

```
 React UI (features/*, ui/*)
   │ TanStack Query hooks: SSR snapshot → live cache
   ▼
 TournamentClient (interface)     → HTTP implementation, base URL configurable
 RealtimeTransport (interface)    → Supabase Broadcast │ SSE │ polling fallback
 ═════════════ HTTP contract: Zod schemas in src/contracts ═════════════
 Route handlers (src/app/api)     → auth, parsing, error mapping
 Use-cases (tournament-service)   → rules, audit, publish
 TournamentRepository (interface) → Postgres via Drizzle │ in-memory (seeded)
 RealtimePublisher (interface)    → Supabase Broadcast │ in-process emitter
 Domain (src/domain)              → pure TypeScript: fixtures, validation, standings, matrix
```

- **Two ways to swap the backend.**
  - *HTTP contract:* another backend, for example Laravel, implements the endpoints listed in [`src/contracts/index.ts`](src/contracts/index.ts). Set `NEXT_PUBLIC_API_BASE_URL` and the whole UI talks to it.
  - *Repository:* storage can be replaced without touching the business rules.
- **Push "changed", then refetch.**
  - Live-update events contain no data. Clients refetch one snapshot and calculate every view from it with the same pure functions the server uses.
  - This is always consistent, works over any transport, and gives nothing to spoof.
  - If the push channel drops, the client polls every 15 seconds and fully resyncs when it reconnects.
- **Pages are partially prerendered.**
  - Next.js 16 Cache Components serves a static shell and streams in live data.
  - The client components start from the server's data, so the first paint isn't a loading spinner.

### Project structure

```
src/
  domain/        pure TS business rules + unit tests (fixtures, standings, tiebreakers, matrix)
  contracts/     Zod schemas + API contract shared by server and client
  server/        use-cases, repositories, realtime publisher, PIN sessions, seed data
  client/        API client, realtime transports, query hooks
  features/      player, leaderboard, matrix, matches, teams, score-entry, screen, admin, create, history
  ui/            design-system primitives (Button, Monogram, Sheet, Tabs, Toast, NumberRoll, …)
  app/           routes only, kept thin
e2e/             Playwright: live scoring across two browsers, access control
drizzle/         SQL migrations (schema + RLS)
```

## Design system

The tokens come from signifly.com's production CSS. Details are in [`docs/STRATEGY.md` §7](docs/STRATEGY.md); they're implemented in [`src/app/globals.css`](src/app/globals.css).

- **Type:**
  - A single weight (400), as Signifly uses for Aeonik. Hierarchy comes from size and grey, never bold.
  - Text scales with the screen width: `font-size: max(16px, min(22px, .9vw))`, raised further for screen mode.
  - Signifly's own type scale and the small grey "kicker" labels.
  - Aeonik is licensed, so **Geist** stands in. Switching to Aeonik is a one-line change in `layout.tsx`.
- **Colour:**
  - Black and white, with grey for secondary text.
  - Signifly's signal green `#98FE00` and status dots used sparingly.
  - Eight bright team colours, used only on the team tiles.
- **Layout:** a 12-column grid, a 90rem container, Signifly's page margins, 1px lines instead of cards or shadows, near-square corners and pill buttons.
- **Motion:** Signifly's own curves.
  - Lines draw in from the left.
  - Link underlines grow on hover.
  - Sheets slide in (`cubic-bezier(.22,1,.36,1)`).
  - Status dots pulse; new results flash.
  - Floating champion statement.
  - Plus rows that slide to their new rank, rolling numbers, and stepped transitions in score entry.
  - Everything respects `prefers-reduced-motion`.

## Tests

```bash
pnpm test        # Vitest: domain rules + use-cases (51 tests)
pnpm test:e2e    # Playwright on desktop + phone (uses your installed Chrome)
pnpm typecheck && pnpm lint
```

**The end-to-end suite** (desktop and phone):
1. A player picks their name and enters a score; a separate TV browser shows it without a reload; Undo removes it everywhere.
2. Changing a score can't be saved without a reason and a name; the TV says "Result edited" (and nothing about who or why); the match history shows the reason and the name.
3. The API refuses an anonymous change (`422`) and a change without a reason (`422`).
4. The scorekeeper page asks for the PIN and rejects a wrong one.

## Deploying (Vercel + Supabase)

Serverless functions don't share memory, so production needs Postgres and Supabase Realtime.

1. **Create a Supabase project.** From it, copy:
   - the connection strings: the transaction pooler (port 6543) and the session pooler (port 5432),
   - the project URL,
   - the anon (publishable) key.
2. **Set up the database locally.** Fill in `.env.local` from [`.env.example`](.env.example), then run:
   ```bash
   pnpm db:migrate   # creates tables + enables RLS
   pnpm db:seed      # demo tournaments (PIN 1234); add --reset to refresh
   ```
3. **Deploy on Vercel.**
   - Import the repo.
   - Add `DATABASE_URL`, `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `SESSION_SECRET` (generate with `openssl rand -base64 32`).
   - Deploy.


## What I'd do next

- **Real identity without passwords:** Slack sign-in, so the name on an edit is a fact instead of a claim.
- **Tell the people affected:** a Slack DM to both teams when one of their scores is edited.
- **All-time player stats and an Elo rating** across tournaments, since players change teams.
- **Notifications:** a Slack post for every result and for every correction.
- **Kiosk mode:** a PWA install for the TVs and an automatic reload after each deploy.
- **Server-backed rate limiting** (Redis), and moving the PIN to a short-lived QR code shown on the screen in scorekeeper mode.
