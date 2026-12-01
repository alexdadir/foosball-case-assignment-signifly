import { expect, test, type Browser, type Page } from "@playwright/test";

/**
 * Sign-ups end to end: the scorekeeper creates a tournament and shares a
 * link, players sign their own teams up from their phones, everything shows
 * up live, and starting the tournament turns every sign-up page into the
 * scoreboard.
 */
test.describe.configure({ mode: "serial" });

async function createWithSignUps(page: Page, name: string) {
  await page.goto("/t/new");
  await page.getByPlaceholder("e.g. Winter Cup 2026").fill(name);
  await expect(page.getByRole("radio", { name: /Fixed teams/ })).toHaveAttribute("aria-checked", "true");
  // No teams typed in, so everyone signs up with the link.
  await page.getByPlaceholder("••••").fill("2468");
  await page.getByRole("button", { name: "Create & open sign-ups" }).click();
  await page.waitForURL(/\/t\/[a-z0-9-]+\/admin$/);
  await expect(page.getByRole("heading", { name: /Share the link/ })).toBeVisible();
  return new URL(page.url()).pathname.replace(/\/admin$/, "");
}

/** A colleague opens the shared link in their own browser. */
async function openSignUpPage(browser: Browser, path: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(`${path}/join`);
  await expect(page.getByRole("heading", { name: "Register your team" })).toBeVisible();
  return { page, close: () => context.close() };
}

async function fillTeam(page: Page, you: string, teammate: string) {
  await page.getByLabel(/^Your name/).fill(you);
  await page.getByLabel(/^Teammate/).fill(teammate);
}

test("players sign themselves up and the scorekeeper starts the tournament", async ({ page, browser }, testInfo) => {
  const path = await createWithSignUps(page, `Sign-ups ${testInfo.project.name} ${Date.now()}`);

  const ann = await openSignUpPage(browser, path);
  await fillTeam(ann.page, "Ann Berg", "Bo Holm");
  await ann.page.getByRole("button", { name: "Sign up", exact: true }).click();
  await expect(ann.page.getByText("You're in", { exact: true })).toBeVisible();
  await expect(ann.page.getByText("See you at the table, Ann.")).toBeVisible();

  // The scorekeeper's console updates without a reload.
  await expect(page.getByText("Ann Berg & Bo Holm")).toBeVisible();

  // A player can't be on two teams; the form says where they already are, before saving.
  const cy = await openSignUpPage(browser, path);
  await fillTeam(cy.page, "Cy Dahl", "bo holm");
  await expect(cy.page.getByText("Bo Holm is already in, on Ann & Bo.")).toBeVisible();
  await cy.page.getByLabel(/^Teammate/).fill("Di Lund");
  await cy.page.getByLabel(/^Team name/).fill("Goal Diggers");
  await cy.page.getByRole("button", { name: "Sign up", exact: true }).click();
  await expect(cy.page.getByText("You're in", { exact: true })).toBeVisible();
  await expect(page.getByText("Cy Dahl & Di Lund")).toBeVisible();

  // Start: the fixtures are drawn and every open sign-up page becomes the dashboard.
  await page.getByRole("button", { name: /Start tournament/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Start tournament" }).click();
  await expect(page.getByText("0 of 1 played")).toBeVisible();
  await expect(ann.page.getByText("Playing as Ann Berg")).toBeVisible({ timeout: 20_000 });
  await expect(ann.page.getByText("Goal Diggers").first()).toBeVisible();

  await ann.close();
  await cy.close();
});

test("only a team's own browser, or the scorekeeper, can change its sign-up", async ({ page, browser }, testInfo) => {
  const path = await createWithSignUps(page, `Sign-up rules ${testInfo.project.name} ${Date.now()}`);
  const api = `/api/tournaments${path.replace(/^\/t/, "")}`;
  const entry = (members: string[]) => ({ name: "", members, color: "green" });

  const owner = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
  const stranger = await browser.newContext({ baseURL: testInfo.project.use.baseURL });
  const created = await owner.request.post(`${api}/registrations`, { data: entry(["Eve Moss"]) });
  expect(created.status()).toBe(201);
  const { teamId } = (await created.json()) as { teamId: string };

  // Someone else can't withdraw it…
  expect((await stranger.request.delete(`${api}/registrations/${teamId}`)).status()).toBe(401);
  // …but the browser that signed it up can change it.
  const updated = await owner.request.put(`${api}/registrations/${teamId}`, {
    data: { ...entry(["Eve Moss", "Finn Lau"]), actor: "Eve Moss" },
  });
  expect(updated.status()).toBe(200);
  expect((await updated.json()).teams[0].name).toBe("Eve & Finn");

  // The scorekeeper (whose browser created the tournament) cuts it to two spots; the third team is turned away.
  const settings = await page.request.put(`${api}/registration`, { data: { closesAt: null, maxTeams: 2 } });
  expect(settings.status()).toBe(200);
  expect((await stranger.request.post(`${api}/registrations`, { data: entry(["Gus Kirk"]) })).status()).toBe(201);
  const full = await stranger.request.post(`${api}/registrations`, { data: entry(["Hal Bro"]) });
  expect(full.status()).toBe(423);
  // Players can't change the spots.
  expect((await stranger.request.put(`${api}/registration`, { data: { closesAt: null, maxTeams: 8 } })).status()).toBe(401);

  await owner.close();
  await stranger.close();
});

test("teams entered up front can wait for sign-ups instead of starting right away", async ({ page }, testInfo) => {
  await page.goto("/t/new");
  await page.getByPlaceholder("e.g. Winter Cup 2026").fill(`Wait for sign-ups ${testInfo.project.name} ${Date.now()}`);
  const players = page.getByPlaceholder("Name", { exact: true });
  await players.nth(0).fill("Ann Berg");
  await players.nth(1).fill("Bo Holm");
  // One team isn't enough to play: the tournament opens for sign-ups.
  await expect(page.getByRole("button", { name: "Create & open sign-ups" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start right away" })).toHaveCount(0);
  await players.nth(2).fill("Cy Dahl");
  // Two teams: starting right away is the default, and waiting is one tap.
  await expect(page.getByRole("button", { name: "Create & start playing" })).toBeVisible();
  await page.getByRole("button", { name: "Wait for sign-ups" }).click();
  await page.getByPlaceholder("••••").fill("2468");
  await page.getByRole("button", { name: "Create & open sign-ups" }).click();
  await page.waitForURL(/\/t\/[a-z0-9-]+\/admin$/);

  // Sign-ups are open with both teams already in, and nothing is played until the scorekeeper starts.
  await expect(page.getByRole("heading", { name: /Share the link/ })).toBeVisible();
  await expect(page.getByText("Ann Berg & Bo Holm")).toBeVisible();
  await expect(page.getByRole("button", { name: /Start tournament/ })).toBeVisible();
});

test("a team joins after the first score, and its matches go into the queue", async ({ page, browser }, testInfo) => {
  // Three colleagues start playing right away; sign-ups stay open for others.
  await page.goto("/t/new");
  await page.getByPlaceholder("e.g. Winter Cup 2026").fill(`Late entry ${testInfo.project.name} ${Date.now()}`);
  await expect(page.getByRole("checkbox", { name: /Others can sign up with a link/ })).toBeChecked();
  await page.getByRole("button", { name: "Add team" }).click();
  const players = page.getByPlaceholder("Name", { exact: true });
  for (const [i, name] of ["Ann Berg", "Cy Dahl", "Ed Falk"].entries()) await players.nth(i * 2).fill(name);
  // Two teams or more: play starts right away unless the scorekeeper waits for sign-ups.
  await expect(page.getByRole("button", { name: "Start right away" })).toHaveAttribute("aria-pressed", "true");
  await page.getByPlaceholder("••••").fill("2468");
  await page.getByRole("button", { name: "Create & start playing" }).click();
  await page.waitForURL(/\/t\/[a-z0-9-]+\/admin$/);
  const path = new URL(page.url()).pathname.replace(/\/admin$/, "");
  const api = `/api/tournaments${path.replace(/^\/t/, "")}`;
  await expect(page.getByText("0 of 3 played")).toBeVisible();

  // The first game is played.
  const { matches } = (await (await page.request.get(api)).json()) as {
    matches: Array<{ id: string; order: number; version: number }>;
  };
  const first = matches.find((m) => m.order === 1)!;
  const scored = await page.request.put(`${api}/matches/${first.id}/result`, {
    data: { homeScore: 10, awayScore: 7, expectedVersion: first.version, actor: "Ann Berg" },
  });
  expect(scored.ok()).toBe(true);
  await expect(page.getByText("1 of 3 played")).toBeVisible();

  // A colleague walks by: the dashboard offers to join, and the form says what joining means.
  const context = await browser.newContext();
  const late = await context.newPage();
  await late.goto(path);
  await late.getByRole("link", { name: "Join", exact: true }).click();
  await expect(late.getByRole("heading", { name: "Join the tournament" })).toBeVisible();
  await expect(late.getByText(/joining adds 3 matches/)).toBeVisible();
  await late.getByLabel(/^Your name/).fill("Gus Kirk");
  await late.getByRole("button", { name: "Sign up", exact: true }).click();

  // Straight onto the scoreboard, with three new matches and the played one untouched.
  await expect(late.getByText("Playing as Gus Kirk")).toBeVisible({ timeout: 20_000 });
  await expect(late.getByText("1 of 6 played")).toBeVisible();
  await expect(page.getByText("1 of 6 played")).toBeVisible({ timeout: 20_000 });

  // The scorekeeper closes sign-ups: the link now shows the tournament instead of the form.
  await page.getByRole("button", { name: "Close sign-ups" }).click();
  await expect(page.getByRole("heading", { name: "Sign-ups are closed" })).toBeVisible();
  const after = await browser.newContext();
  const visitor = await after.newPage();
  await visitor.goto(`${path}/join`);
  await expect(visitor.getByText("Sign-ups have closed. Here's how the tournament is going.")).toBeVisible();
  await expect(visitor.getByRole("link", { name: "Join", exact: true })).toHaveCount(0);

  await context.close();
  await after.close();
});
