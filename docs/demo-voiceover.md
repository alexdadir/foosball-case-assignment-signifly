# Demo run sheet

**The storyline:** the deck ends on the core-action idea: what you do depends on who you are and where the tournament is. The demo proves it. Each act is one person at one stage of a tournament, doing their core action, with the decision behind it.

The order:

1. Open with the live moment, a score landing on the TV.
2. Stay on the hardest decision: integrity.
3. Go back to how a tournament starts.
4. End on the finale.

**Length:** about 13 minutes in full, about 8 in the short version.

---

## Before the meeting

1. **Reset the demo data** on the deployed database: `pnpm db:seed --reset` (see the README's deploy section). Rehearsals change the data, so do it after your last run-through.
2. **Set up the finale:** on `/t/friday-bar-showdown`, enter 2 of its 3 results, so the last one finishes the tournament live in Act 8.
3. **Open the screens:**
   - **Shared screen or TV:** `/t/autumn-cup-2026/screen`.
   - **Phone A (you):** a private tab, so it asks "Who are you?". If you're presenting remotely, mirror the phone or use a narrow browser window.
   - **Phone B (someone else):** another private window, used to edit a score.
   - **Laptop tab:** `/t/autumn-cup-2026/admin`, with the PIN not entered yet.
4. **Fallback:** if the network or the deployment fails, run `pnpm dev` and use the same routes on localhost. It runs on seeded in-memory data, with live updates.

---

## The flow at a glance

| # | Who · tournament status | Core action | Decision to talk about | Time |
|---|---|---|---|---|
| 1 | Whoever runs the TV · live | Put it on screen | One record per match; the TV shows *that* something changed, not who | 1 min |
| 2 | A player · live | Enter a score | No accounts, just "who are you?"; impossible scores can't be entered | 2.5 min |
| 3 | Another player · a result is wrong | Fix a score | Three integrity options: anyone can fix, nobody silently | 2 min |
| 4 | The scorekeeper · an edit landed | Oversee and revert | Oversight, not typing; PIN once | 1.5 min |
| 5 | An organiser · nothing running | Start a tournament | Share a link instead of typing names; once or twice round-robin | 2 min |
| 6 | Colleagues · sign-ups open | Sign up | Your browser owns your entry; everything live | 2.5 min |
| 7 | A latecomer · already playing | Join late | Tournaments start on a whim | 1 min |
| 8 | The last match · finishing | Finish | It finishes and locks itself | 1 min |

**Short version (about 8 minutes):**
- Acts 1 to 4.
- Act 5: show the create form, without creating anything.
- Act 8.
- Skip Acts 6 and 7, and tell the sign-up story in one line instead.

---

## Act 1 · Put it on screen

**Status:** whoever sets up the TV, with a tournament live.

**Do:** the TV already shows `/t/autumn-cup-2026/screen`.

**Point at:**
- 8 teams, without scrolling.
- A shared rank ("=2"): the tiebreak is explained.
- The results grid, with a yellow dot on an edited result.
- The "Next up" and "Latest result" bars.
- The QR code: "Played? Scan to report your score".

**Say:** Whoever sets up the TV needs screen mode, and it's one click from the dashboard. It's dark, it never scrolls, and it's readable from five metres away. On paper, every result is written twice, once in each team's row, so the copies drift. Here each match is one record, and the grid, the standings and this screen are all calculated from it, so they can't disagree. When a score comes in, the TV updates by itself; nobody touches it.

## Act 2 · Enter a score

**Status:** a player, with a tournament live.

**Do:**
1. On phone A, scan the QR code on the TV.
2. At "Who are you?", pick **Freja Holm**.
3. Point out the personal view: your team highlighted, your next match, **Enter score**.
4. Tap **Enter score**, tap the winner, tap the loser's goals, read the sentence back, then **Save**.
5. Turn to the TV.

**Say, on picking your name:** The core actions are only fast if you never have to repeat yourself. The first time you open a tournament, it asks who you are: one tap on your name, or "just watching". The browser remembers that. From then on the page is about you: your team highlighted, your next match at the top, your name already filled in when you enter a score. The homepage also opens the last tournament you looked at. There are no accounts anywhere. This is convenience, not security; honesty comes from the public history.

**Say, on entering the score:** It's first to 10, so the winner always has 10. You tap who won, then the loser's goals on a 0 to 9 grid. That makes impossible scores like 10–10 or 7–3 impossible to enter, instead of catching them afterwards. The confirmation says the result in words, like "Freja & Mads win 10–7", which catches swapped teams, the most common mistake. After saving there's a 10-second undo.

**Point at the TV:** a banner announces the result, the cell flashes, the rows slide to their new ranks and the points roll. That's the brief's "pushed to every instance".

## Act 3 · Fix a score

**Status:** another player, and a result is wrong.

**Do:**
1. On phone B, open `/t/autumn-cup-2026`.
2. Open the **Matches** tab, then the match you just entered.
3. Tap **Change the score** and change the loser's goals.
4. Pick the reason **Wrong goal count** and a name.
5. Read the warning aloud: "Everyone will see this change, with your name and reason." Then save.
6. On the TV, "Result edited" appears. On phone B, open the match's **History**.

**Say, on the decision:** The brief says teams get competitive and scores shouldn't be too easy to manipulate. I considered three models:

- **Only the admin enters or edits scores.** It's safe, but one person becomes a queue at the table.
- **Both teams confirm each result.** That's an extra step after every single match, and without user accounts a "confirmation" only proves that someone tapped a button.
- **Anyone can fix a score, but never anonymously.** That's the one I chose: openness with accountability, the Wikipedia model of open editing, a visible history and easy reverts. The honest path stays fast, and cheating becomes a public act.

**Say, on what happens now:** The server refuses a change without a name and a reason. The match is marked "Edited" on the grid, in the match list and on the TV. The TV only says *that* it changed; the who and why live here in the history: before and after, who, why, and from which device.

## Act 4 · The scorekeeper reverts it

**Status:** the scorekeeper, after an edit has landed.

**Do:**
1. In the laptop tab (`/t/autumn-cup-2026/admin`), enter PIN `1234`.
2. In the recent edits, find the change from Act 3 and tap **Revert**.
3. Watch the TV and the standings go back.

**Say:** The scorekeeper types the PIN once, and the browser keeps them in for 12 hours. Their job is oversight, not typing. Every edit shows up in their feed as it lands, with a one-tap revert. The standings are always calculated from the results and never stored, so an admin's fix shows up in the leaderboard immediately; that's in the brief too. They can also fix any score, remove or add teams, and finish the tournament, which locks every result. That's enough friction that nobody wants to cheat.

## Act 5 · Start a tournament

**Status:** an organiser, with nothing running.

**Do:**
1. Click **New tournament** in the header, and name it.
2. Point at the options as you go:
   - **Fixed teams** or **Random teams**.
   - **Others sign up with a link**.
   - **Start right away** or **Wait for sign-ups**.
   - Games played to 5, 7 or 10.
   - **Each pair plays**: Once or Twice (home & away).
   - The scorekeeper PIN.
3. Choose **Wait for sign-ups**, then **Create & open sign-ups**. It lands on your sign-up console; creating it made you the scorekeeper.

**Say, at "Each pair plays":** The brief's example table lists every pair both ways, A v B and B v A, so I let the organiser choose single or double round-robin.

**Say, on sign-ups (an iteration story):** In the first version, only the scorekeeper could create the tournament and type in every team and player. When I used it, that felt wrong. It's the most tedious job, names get misspelled, and it makes one person a bottleneck. So now sign-ups are the default. The scorekeeper creates the tournament and shares one link, either as a copy-paste Slack message or as a QR code on the TV, and colleagues sign their own teams up. Typing the teams in yourself is still one tap away.

## Act 6 · Sign up (an audience moment)

**Status:** colleagues, with sign-ups open.

**Do:**
1. Put the new tournament's `/screen` on the TV. It shows the sign-up poster with a big QR code.
2. Ask the interviewers to scan it and sign up: a name, an optional teammate and a colour.
3. Each new team gets a banner on the TV and appears on your console.
4. On the console, tap **Start**, then confirm at **Start the tournament?**.
5. Their phones turn into the scoreboard, with their own team already picked.

**Fallback (remote or a quiet room):** sign a team up yourself on phone A at `/t/winter-cup-2026/join`, with `/t/winter-cup-2026/screen` on the TV.

**Say:** Signing up takes a minute and needs no account. Mistakes are caught while you type, like "Signe is already in, on Alex & Signe". Everyone sees who's in, live. The browser you signed up from is the key to your entry, so nobody else can change it except the scorekeeper. An optional deadline and a spot limit close sign-ups by themselves. When the scorekeeper starts, every open sign-up page turns into the scoreboard, already knowing who you are.

## Act 7 · Join late

**Status:** a latecomer, with the tournament already being played.

**Do:**
1. On phone B, open the new tournament's join link and sign up one more team.
2. Open the **Matches** tab: the newcomer's matches are spread through the queue.

**Say:** Tournaments in an office start on a whim. A few people want to play now, but others should still be able to join. So you can start straight away, and sign-ups stay open until the scorekeeper closes them or the deadline or spot limit is reached. A late team gets one match against every team, woven into the queue so nobody plays twice in a row, and nothing already played changes.

## Act 8 · The last score

**Status:** the last match, with the tournament about to finish.

**Do:**
1. Switch the TV to `/t/friday-bar-showdown/screen`.
2. On phone A, open `/t/friday-bar-showdown` and enter the last result.
3. The TV shows a "Full time" card, then the podium with fireworks, then the final table.

**Say:** When the last score lands, the tournament finishes by itself and every result locks. The scorekeeper can reopen it, and that's logged too.

**Close with:** That's the whole loop: start, sign up, play, fix and finish, each one a click from home. Happy to go into how it works under the hood. Then move to the architecture slide.

---

## Extras, if there's time or they ask

- **The random draw:** on `/t/lunch-shuffle/admin` (PIN `1234`), tap **Draw teams**, then shuffle a few times, then **Lock in & start**. With 7 players, the odd one out plays solo, and who that is is random.
- **Two people edit the same match at once:** the second sees "this was just changed", so nothing is overwritten silently.
- **The TV loses Wi-Fi:** it reconnects, polls every 15 seconds in the meantime, and resyncs.
- **A finished tournament:** `/t/summer-slam-2026` shows the champions, with results locked.

## How the demo covers the brief

| The brief asks for | Shown in |
|---|---|
| Up to 8 teams, easy to recognise | Act 1 |
| Info-screens and phones | Acts 1 and 2 |
| Admin edits show in the leaderboard | Act 4 |
| Not too easy to manipulate | Acts 3 and 4 |
| Pushed to every instance | Acts 2, 3 and 6 |
| Fast, smooth, a Signifly feel | Throughout |
| Easy to move to a backend | The architecture slide, after the demo |

## If they ask

### Trade-offs

Be honest about the limits.

- Without accounts, a name on an edit is a claim, not proof. The design makes cheating public, not impossible.
- The scorekeeper PIN is one shared PIN per tournament.
- The limit on PIN guesses is kept in memory, so it isn't shared across serverless instances. Redis would fix that.

### What I'd do next

In order of value:

1. Slack sign-in, so the name on an edit is a verified fact.
2. A Slack message to both teams when one of their scores is edited.
3. All-time player stats and Elo ratings, since people change teams.
4. A kiosk mode for the TVs that reloads itself after each deploy.
