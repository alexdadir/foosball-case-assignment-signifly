import { expect, test, type Page } from "@playwright/test";

/**
 * The core promise of the product, end to end: a player enters a score on
 * their phone and every open screen updates by itself. Anyone can fix a
 * score, but never silently.
 */
test.describe.configure({ mode: "serial" });

async function createTournament(page: Page, name: string) {
  await page.goto("/t/new");
  await page.getByPlaceholder("e.g. Winter Cup 2026").fill(name);
  // This test types every team in up front: with two or more teams, play starts right away.
  await page.getByRole("button", { name: "Add team" }).click();
  await page.getByRole("button", { name: "Add team" }).click();
  const players = page.getByPlaceholder("Name", { exact: true });
  // The last team gets no name, so it goes by its players: "Gus & Hal".
  const teams = [
    ["Rod Rockets", "Ann", "Bo"],
    ["Goal Diggers", "Cy", "Di"],
    ["Spin City", "Ed", "Flo"],
    ["", "Gus", "Hal"],
  ];
  for (const [i, [team, p1, p2]] of teams.entries()) {
    if (team) await page.getByLabel(`Team ${i + 1} name`).fill(team);
    await players.nth(i * 2).fill(p1);
    await players.nth(i * 2 + 1).fill(p2);
  }
  await expect(page.getByLabel("Team 4 name")).toHaveAttribute("placeholder", "Gus & Hal");
  await page.getByPlaceholder("••••").fill("2468");
  await page.getByRole("button", { name: "Create & start playing" }).click();
  await page.waitForURL(/\/t\/[a-z0-9-]+\/admin$/);
  return new URL(page.url()).pathname.replace(/\/admin$/, "");
}

async function pickName(page: Page, name: string) {
  await page.getByRole("button", { name: /Pick your name|Not you\?/ }).first().click();
  await page.getByRole("dialog").getByRole("button", { name, exact: true }).click();
  await expect(page.getByText(`Playing as ${name}`)).toBeVisible();
}

/** A second, independent browser plays the info-screen by the table. */
async function openScreen(browser: import("@playwright/test").Browser, path: string) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const screen = await context.newPage();
  await screen.goto(`${path}/screen`);
  await expect(screen.getByText("Live", { exact: true })).toBeVisible({ timeout: 15_000 });
  return { screen, close: () => context.close() };
}

/** Two taps (winner, loser's goals), then the confirm step. */
async function enterScore(page: Page, winner: RegExp, loserGoals: number) {
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("Who won?")).toBeVisible();
  await sheet.getByRole("button", { name: winner }).click();
  await sheet.getByRole("button", { name: String(loserGoals), exact: true }).click();
  return sheet;
}

/** Reporting your own match celebrates it; this closes the moment so the page is usable again. */
async function closeCelebration(page: Page) {
  const celebration = page.getByTestId("celebration");
  await celebration.getByRole("button", { name: /Thanks!|Got it/ }).click();
  await expect(celebration).toHaveCount(0);
}

/** Opens the details of the one played match from the match list (a tab on phones). */
async function openPlayedMatch(page: Page) {
  await page.getByRole("tab", { name: "Matches" }).filter({ visible: true }).first().click();
  await page
    .getByRole("button", { name: /\d+, .* \d+ — details$/ })
    .first()
    .click();
  return page.getByRole("dialog");
}

test("a score entered by a player appears on every screen", async ({ page, browser }, testInfo) => {
  const path = await createTournament(page, `E2E ${testInfo.project.name} ${Date.now()}`);
  const { screen, close } = await openScreen(browser, path);
  await expect(screen.getByText("No results yet")).toBeVisible();

  // Ann picks her name and enters her next match. Her name signs the score.
  await page.goto(path);
  await pickName(page, "Ann");
  await page.getByRole("button", { name: "Enter score" }).first().click();
  const sheet = await enterScore(page, /Rod Rockets/, 7);
  await expect(sheet.getByText(/Rod Rockets win/)).toBeVisible();
  await expect(sheet.getByLabel("Your name")).toHaveValue("Ann");
  await sheet.getByRole("button", { name: "Save score" }).click();
  await expect(page.getByText(/^Saved ·/)).toBeVisible();
  // Her own match, her win: the moment is hers.
  await expect(page.getByTestId("celebration").getByRole("heading", { name: "What a start." })).toBeVisible();

  // The screen updates without a reload: announcement + grid.
  await expect(screen.getByText(/^Rod Rockets win against /)).toBeVisible({ timeout: 10_000 });
  await expect(screen.getByLabel(/Rod Rockets 10, .* 7 — win/).first()).toBeVisible();

  // Undo puts it back everywhere — and the celebration bows out with it.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByTestId("celebration")).toHaveCount(0);
  await expect(screen.getByText("No results yet")).toBeVisible({ timeout: 10_000 });
  await close();
});

test("changing a score needs a reason and a name, and shows as edited", async ({ page, browser }, testInfo) => {
  const path = await createTournament(page, `E2E edit ${testInfo.project.name} ${Date.now()}`);
  await page.goto(path);
  await pickName(page, "Ann");
  await page.getByRole("button", { name: "Enter score" }).first().click();
  await (await enterScore(page, /Rod Rockets/, 7)).getByRole("button", { name: "Save score" }).click();
  await expect(page.getByText(/^Saved ·/)).toBeVisible();
  await closeCelebration(page);

  const { screen, close } = await openScreen(browser, path);

  // Someone fixes it: the other team actually won.
  await (await openPlayedMatch(page)).getByRole("button", { name: "Change the score" }).click();
  const sheet = await enterScore(page, /Goal Diggers|Spin City|Gus & Hal/, 7);
  const save = sheet.getByRole("button", { name: "Save change" });
  await expect(save).toBeDisabled(); // no reason yet
  await sheet.getByRole("button", { name: "Wrong winner" }).click();
  await sheet.getByLabel("Your name").fill("");
  await expect(save).toBeDisabled(); // no name
  await sheet.getByLabel("Your name").fill("Cy");
  await save.click();
  await expect(page.getByRole("status").getByText(/^Edited ·/)).toBeVisible();

  // The TV just says it was edited; the who and why live in the history.
  await expect(screen.getByText("Result edited")).toBeVisible({ timeout: 10_000 });
  await expect(screen.getByText("Wrong winner")).toHaveCount(0);
  await close();

  const details = await openPlayedMatch(page);
  await expect(details.getByText("Edited", { exact: true })).toBeVisible();
  await expect(details.getByText(/“Wrong winner”/)).toBeVisible();
  await expect(details.getByText(/by Cy \(Goal Diggers\)/)).toBeVisible();
});

test("a team without a name goes by its players, and can pick one", async ({ page }, testInfo) => {
  const path = await createTournament(page, `E2E names ${testInfo.project.name} ${Date.now()}`);
  await page.goto(path);
  await expect(page.getByText("Gus & Hal").first()).toBeVisible();

  // Picking your name offers (never forces) a team name when you don't have one yet.
  await page.getByRole("button", { name: "Pick your name" }).first().click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Gus", exact: true }).click();
  await expect(sheet.getByText("Name your team?")).toBeVisible();
  await sheet.getByLabel("Team name").fill("Table Tamers");
  await sheet.getByRole("button", { name: "Save team name" }).click();

  await expect(page.getByText("Your team is now called Table Tamers")).toBeVisible();
  await expect(page.getByText("Playing as Gus")).toBeVisible();
  await expect(page.getByRole("button", { name: "Rename" })).toBeVisible();

  // A team that already has a name isn't asked again.
  await page.getByRole("button", { name: "Not you?" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Ann", exact: true }).click();
  await expect(page.getByText("Name your team?")).toHaveCount(0);
  await expect(page.getByText("Playing as Ann")).toBeVisible();
});

test("the API refuses anonymous changes and edits without a reason", async ({ request }) => {
  const snapshot = await (await request.get("/api/tournaments/autumn-cup-2026")).json();
  const played = snapshot.matches.find((m: { result: unknown }) => m.result);
  const url = `/api/tournaments/autumn-cup-2026/matches/${played.id}/result`;

  const anonymous = await request.put(url, {
    data: { homeScore: 10, awayScore: 0, expectedVersion: played.version },
  });
  expect(anonymous.status()).toBe(422);

  const noReason = await request.put(url, {
    data: { homeScore: 0, awayScore: 10, expectedVersion: played.version, actor: "Mallory" },
  });
  expect(noReason.status()).toBe(422);
  expect((await noReason.json()).error.message).toMatch(/why/);
});

test("the admin page asks for the PIN and rejects a wrong one", async ({ page }, testInfo) => {
  const path = await createTournament(page, `E2E pin ${testInfo.project.name} ${Date.now()}`);
  await page.getByRole("button", { name: "Lock scorekeeper mode" }).click();
  await expect(page.getByText("Enter the tournament PIN")).toBeVisible();
  await page.getByRole("textbox", { name: "PIN" }).fill("9999");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByText("That PIN doesn't match this tournament.")).toBeVisible();
  await page.getByRole("textbox", { name: "PIN" }).fill("2468");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByText("Scorekeeper mode")).toBeVisible();
  // Return to player view works without locking.
  await page.getByRole("link", { name: "Player view" }).click();
  await page.waitForURL(new RegExp(`${path}$`));
});

test("anyone can report a score right away without picking their name first, and QR ?report=1 opens the match picker", async ({
  page,
}, testInfo) => {
  const path = await createTournament(page, `E2E quick ${testInfo.project.name} ${Date.now()}`);

  // Freshly created tournament lands on a Ready-to-play launchpad with Share & QR.
  await expect(page.getByText("Ready to play")).toBeVisible();

  // Visit public dashboard with zero setup: "Enter score" is immediately available.
  await page.goto(path);
  await page.getByRole("button", { name: "Enter score" }).first().click();
  const sheet = await enterScore(page, /Rod Rockets/, 6);
  // Sign with one tap using the match's player chips.
  await sheet.locator('[aria-label="Players in this match"]').getByRole("button").first().click();
  await sheet.getByRole("button", { name: "Save score" }).click();
  await expect(page.getByRole("status").getByText(/^Saved ·/)).toBeVisible();
  await closeCelebration(page);

  // Clicking an unplayed match in the grid goes straight to score entry (no empty history detour).
  if (testInfo.project.name === "phone") {
    await page.getByRole("tab", { name: "Grid" }).click();
  }
  await page.getByRole("button", { name: /not played yet/ }).first().click();
  await expect(page.getByRole("dialog").getByText("Who won?")).toBeVisible();
  await page.getByRole("dialog").getByRole("button", { name: "Close" }).click();

  // Scanning the TV QR code (`?report=1`) opens the match picker straight away.
  await page.goto(`${path}?report=1`);
  await expect(page.getByRole("dialog").getByText("Which match did you play?")).toBeVisible();
});

test("reporting your own match celebrates a win and encourages after a loss — but not for anyone else", async ({
  page,
}, testInfo) => {
  const path = await createTournament(page, `E2E cheers ${testInfo.project.name} ${Date.now()}`);
  await page.goto(path);
  await pickName(page, "Ann");
  const celebration = page.getByTestId("celebration");

  // A win: the black stage, confetti and a cheer. Escape closes it.
  await page.getByRole("button", { name: "Enter score" }).first().click();
  await (await enterScore(page, /Rod Rockets/, 4)).getByRole("button", { name: "Save score" }).click();
  await expect(celebration.getByRole("status")).toHaveAttribute("data-outcome", "win");
  await expect(celebration.getByRole("heading", { name: "What a start." })).toBeVisible();
  await expect(celebration.locator("canvas")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await expect(celebration).toHaveCount(0);

  // A loss: no confetti, kind words, and the next chance to bounce back.
  await page.getByRole("button", { name: "Enter score" }).first().click();
  await (await enterScore(page, /Goal Diggers|Spin City|Gus & Hal/, 6)).getByRole("button", { name: "Save score" }).click();
  await expect(celebration.getByRole("status")).toHaveAttribute("data-outcome", "loss");
  await expect(celebration.locator("canvas")).toHaveCount(0);
  await expect(celebration.getByText(/Bounce back|last match/)).toBeVisible();
  await closeCelebration(page);

  // Reporting a match you only watched just gets the usual toast.
  await page.getByRole("button", { name: "Any match" }).first().click();
  await page
    .getByRole("dialog")
    .getByRole("button")
    .filter({ hasText: /Goal Diggers|Spin City|Gus & Hal/, hasNotText: /Rod Rockets/ })
    .first()
    .click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: /Goal Diggers|Spin City|Gus & Hal/ }).first().click();
  await sheet.getByRole("button", { name: "2", exact: true }).click();
  await expect(sheet.getByLabel("Your name")).toHaveValue("Ann");
  await sheet.getByRole("button", { name: "Save score" }).click();
  await expect(page.getByRole("status").getByText(/^Saved · .*(10–2|2–10)/)).toBeVisible();
  await expect(celebration).toHaveCount(0);
});

test("a toast steps aside for the next score sheet, and its Undo leaves that sheet open", async ({ page }, testInfo) => {
  const path = await createTournament(page, `E2E toast ${testInfo.project.name} ${Date.now()}`);
  await page.goto(path);
  await pickName(page, "Ann");
  await page.getByRole("button", { name: "Enter score" }).first().click();
  await (await enterScore(page, /Rod Rockets/, 3)).getByRole("button", { name: "Save score" }).click();
  await closeCelebration(page);

  // Straight on to the next match while "Saved · Undo" is still up: every tap lands first time.
  const toasts = page.locator("[data-toast-region]");
  await page.getByRole("button", { name: "Enter score" }).first().click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: /Rod Rockets/ }).click({ timeout: 2_000 });
  await sheet.getByRole("button", { name: "5", exact: true }).click({ timeout: 2_000 });
  const save = sheet.getByRole("button", { name: "Save score" });
  await expect(toasts.getByText(/^Saved ·/)).toBeVisible();
  const toastBox = (await toasts.getByText(/^Saved ·/).boundingBox())!;
  const saveBox = (await save.boundingBox())!;
  const overlaps =
    toastBox.x < saveBox.x + saveBox.width &&
    saveBox.x < toastBox.x + toastBox.width &&
    toastBox.y < saveBox.y + saveBox.height &&
    saveBox.y < toastBox.y + toastBox.height;
  expect(overlaps).toBe(false);

  // Undoing the last match from the toast doesn't throw away the one being entered.
  await toasts.getByText("Undo", { exact: true }).click();
  await expect(toasts.getByText("Undone", { exact: true })).toBeVisible();
  await expect(sheet.getByText(/Rod Rockets win/)).toBeVisible();
  await save.click({ timeout: 2_000 });
  await expect(toasts.getByText(/^Saved · .*(10–5|5–10)/)).toBeVisible();
});
