# Signifly Foosball

A live scoreboard for the office foosball league: a round-robin results grid, a leaderboard that sorts itself, an info-screen mode for the TVs, and a two-tap score entry flow for the scorekeeper. Every open screen updates the moment a result is saved.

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
| `/` | All tournaments, live and finished |
| `/t/autumn-cup-2026` | 8 teams, 17 of 28 matches played, a four-way tie on points (hover the rank to see how it was broken), one corrected result (yellow dot) |
| `/t/autumn-cup-2026/screen` | Info-screen mode for the TVs. Open it next to the admin page. |
| `/t/autumn-cup-2026/admin` | Scorekeeper mode. **Demo PIN: `1234`** |
| `/t/friday-bar-showdown` | The brief's 3 teams with nothing played yet: the empty state |
| `/t/summer-slam-2026` | A finished tournament, with champions shown and results locked |
| `/t/new` | Create a tournament with 2–8 teams |

**The demo moment:** put `/screen` on a big display, open `/admin` on your phone (or scan the QR code on the screen and add `/admin`), and enter a result. On the TV:
- a banner announces the result,
- the cell flashes,
- rows slide to their new ranks,
- points roll to their new values.

## Features

### Spectators (TV and phone)
- **Leaderboard:**
  - Columns: P, W, L, GD, points and the last five results.
  - Arrows show how ranks moved since the last result.
  - Shared ranks show as "=2", with the tiebreak explained on hover.
  - The leader is marked.
- **Results grid** (as in the brief):
  - Each cell shows the row team's score first. Wins are filled.
  - The next match pulses.
  - Hovering a cell highlights its row and column.
  - Corrected results are marked with a yellow dot.
- **Matches list:** upcoming matches in play order, then played matches newest first.
- **Team details:** players and every match the team has played or has left.
- **Public history:** every change, with who made it, from what device, and the reason given.
- **Screen mode:**
  - Dark theme, readable from 3–5 metres, no scrolling.
  - Clock, connection status and "Next up" / "Latest result" bars.
  - A QR code that opens the phone view.
  - A banner when a new result lands.
  - Keeps the TV awake (Screen Wake Lock), hides the cursor and reconnects automatically.

### Scorekeepers
- **Two-tap entry.** Since it's first to 10, the scorekeeper taps the winner, then the loser's goals. Impossible scores (10–10, 7–3) can't be entered.
- **Confirmation in words**: "Dark Mode win 10–6 against Kerning Kings". This catches swapped teams, the most common mistake.
- **10-second undo** after every save.
- **Corrections** ask for an optional reason, which appears in the public history.
- **Finish tournament** locks every result. It can be reopened, and that is logged too.
- **Create a tournament** with 2–8 teams, one or two players each, and a colour per team. Choose the target score and whether each pair plays once or twice (home and away).

## Keeping scores honest without user accounts

The brief rules out users and passwords but asks that scores aren't easy to manipulate. The approach is to make manipulation **hard, visible and reversible**:

1. **Spectator views are read-only.** They contain no edit controls at all.
2. **Each tournament has a scorekeeper PIN.**
   - The PIN is hashed with scrypt.
   - Entering it sets a signed, httpOnly cookie scoped to that one tournament.
   - Repeated wrong guesses are rate-limited.
3. **The server is the authority.**
   - Every write is validated against the foosball rules.
   - Clients never send standings; they are always calculated on the server and in the browser from the stored results.
4. **Optimistic concurrency.** If two scorekeepers edit the same match, the second gets a "this was just updated" message rather than silently overwriting the first.
5. **Append-only, public audit log.** Every record, correction, clearing, finish and reopen is stored with the old and new values, a timestamp, an optional name and reason, and a coarse device label such as "iPhone · Safari".
6. **Finished tournaments are locked.**
7. **Supabase specifics:**
   - Row Level Security is on with no policies, so the public anon key can't touch the tables.
   - Live-update messages carry only `{ slug, version }`. A spoofed message can at most trigger a harmless refetch.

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
  features/      leaderboard, matrix, matches, teams, score-entry, screen, admin, create, history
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
pnpm test        # Vitest: domain rules + use-cases (39 tests)
pnpm test:e2e    # Playwright on desktop + phone (uses your installed Chrome)
pnpm typecheck && pnpm lint
```

**The end-to-end suite:**
1. Creates a tournament.
2. Opens screen mode in a second, independent browser.
3. Enters a result with the two-tap flow.
4. Checks the screen updates without a reload.
5. Undoes the result and checks it disappears everywhere.

It also checks that spectators get a `401` and that a wrong PIN is rejected.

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

The footer of every page shows which storage and live-update mode is active.

## What I'd do next

- **Both teams confirm a result** from their phones before it counts, as an alternative to a single scorekeeper.
- **All-time player stats and an Elo rating** across tournaments, since players change teams.
- **Notifications:** a Slack post for every result and for every correction.
- **Kiosk mode:** a PWA install for the TVs and an automatic reload after each deploy.
- **Server-backed rate limiting** (Redis), and moving the PIN to a short-lived QR code shown on the screen in scorekeeper mode.
