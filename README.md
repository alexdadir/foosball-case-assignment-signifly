# Signifly Foosball

A live scoreboard for the office foosball league. Players enter scores from their phone in two taps, and every screen updates the moment a result lands: the results grid, a self-sorting leaderboard, and an info-screen mode for the office TVs.

**Live demo:** https://signifly-foosball-five.vercel.app · scorekeeper PIN: `1234`

> Case assignment for the Senior Software Engineer role at Signifly.

## Try it

| Page | What to look at |
|---|---|
| [Dashboard](https://signifly-foosball-five.vercel.app/t/autumn-cup-2026) | Pick your name, enter a score, see your next match and the standings |
| [TV screen](https://signifly-foosball-five.vercel.app/t/autumn-cup-2026/screen) | Info-screen mode. Open it next to the dashboard and watch results land live |
| [Scorekeeper](https://signifly-foosball-five.vercel.app/t/autumn-cup-2026/admin) | Recent edits with one-tap revert, finish the tournament (PIN `1234`) |
| [Sign-ups](https://signifly-foosball-five.vercel.app/t/winter-cup-2026/join) | Teams register themselves through a shared link or QR code |
| [Random teams](https://signifly-foosball-five.vercel.app/t/lunch-shuffle/admin) | Players sign up alone, then the scorekeeper draws the teams (PIN `1234`) |
| [New tournament](https://signifly-foosball-five.vercel.app/t/new) | Sign-ups, random teams, or enter 2–8 teams yourself |

**The demo moment:** put the TV screen on a big display, scan its QR code with your phone and enter a score. The TV shows a banner, the cell flashes, rows slide to their new ranks and the points roll up.

## What it does

- **Players:** two-tap score entry, "your next match", your team highlighted in the standings. No accounts; you just pick your name.
- **Spectators:** leaderboard with rank movement and tiebreak explanations, the results grid, match and team history.
- **TV screen:** readable from across the room, live banners for new and edited results, stays awake and reconnects on its own.
- **Sign-ups and random teams:** share one link, let teams register (or draw them at random), and start the tournament when everyone's in.
- **Scorekeeper:** oversight rather than typing: a live feed of edits, one-tap revert, finish and lock a tournament.

## Keeping scores honest without accounts

The brief rules out logins, so the app doesn't pretend to know who you are. Instead:

> **Anyone can fix a score. Nobody can do it silently.**

Every change needs a name and a reason, is marked "Edited" on every screen (including the TV), stays in a public history, and can be reverted by the scorekeeper in one tap. The server validates every score against the rules and calculates the standings itself.

## Under the hood

- **Stack:** Next.js 16, TypeScript, TanStack Query, Zod, Drizzle + Postgres (Supabase), Supabase Realtime, deployed on Vercel.
- **One source of truth:** each match is stored once; the grid, the leaderboard and every other view are calculated from it, so they can't disagree.
- **Swappable backend:** the UI talks to a typed HTTP contract, so another backend (e.g. Laravel) can be plugged in.
- **Tested:** 189 unit tests on the domain rules and use-cases, plus Playwright end-to-end tests across desktop and phone.

### Run it locally

```bash
pnpm install
pnpm dev
```

Open http://localhost:3000. No setup needed: without a database it runs on seeded in-memory data with live updates.

## More

- [`docs/DETAILS.md`](docs/DETAILS.md): the full feature list, integrity model, architecture, design system, tests and deployment
- [`docs/STRATEGY.md`](docs/STRATEGY.md): planning notes and the reasoning behind each decision
