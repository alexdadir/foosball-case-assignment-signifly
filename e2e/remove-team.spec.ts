import { expect, test, type Browser, type Page } from "@playwright/test";

test.describe.configure({ mode: "serial" });

async function createManualTournament(page: Page, name: string) {
  await page.goto("/t/new");
  await page.getByPlaceholder("e.g. Winter Cup 2026").fill(name);
  // Two rows to start with; four teams need two more. With two or more teams, play starts right away.
  await page.getByRole("button", { name: "Add team" }).click();
  await page.getByRole("button", { name: "Add team" }).click();
  const players = page.getByPlaceholder("Name", { exact: true });
  const teams = [
    ["Rod Rockets", "Ann", "Bo"],
    ["Goal Diggers", "Cy", "Di"],
    ["Spin City", "Ed", "Flo"],
    ["Table Tamers", "Gus", "Hal"],
  ];
  for (const [i, [team, p1, p2]] of teams.entries()) {
    await page.getByLabel(`Team ${i + 1} name`).fill(team);
    await players.nth(i * 2).fill(p1);
    await players.nth(i * 2 + 1).fill(p2);
  }
  await page.getByPlaceholder("••••").fill("2468");
  await page.getByRole("button", { name: "Create & start playing" }).click();
  await page.waitForURL(/\/t\/[a-z0-9-]+\/admin$/);
  return new URL(page.url()).pathname.replace(/\/admin$/, "");
}

async function createSignUpTournament(page: Page, name: string) {
  await page.goto("/t/new");
  await page.getByPlaceholder("e.g. Winter Cup 2026").fill(name);
  await page.getByPlaceholder("••••").fill("2468");
  await page.getByRole("button", { name: "Create & open sign-ups" }).click();
  await page.waitForURL(/\/t\/[a-z0-9-]+\/admin$/);
  return new URL(page.url()).pathname.replace(/\/admin$/, "");
}

async function openScreen(browser: Browser, path: string) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const screen = await context.newPage();
  await screen.goto(`${path}/screen`);
  await expect(screen.getByText("Live", { exact: true })).toBeVisible({ timeout: 15_000 });
  return { screen, close: () => context.close() };
}

test("removing a team previews point deductions, voids points across every view, and blocks removing below 2 teams", async ({
  page,
  browser,
  request,
}, testInfo) => {
  const name = `E2E remove team ${testInfo.project.name} ${Date.now()}`;
  const path = await createManualTournament(page, name);
  const slug = path.replace(/^\/t\//, "");

  // Record two wins against Spin City via the public score API so points are unambiguous.
  const initial = await (await request.get(`/api/tournaments/${slug}`)).json();
  const spinCity = initial.teams.find((t: { name: string }) => t.name === "Spin City");
  const rodRockets = initial.teams.find((t: { name: string }) => t.name === "Rod Rockets");
  const goalDiggers = initial.teams.find((t: { name: string }) => t.name === "Goal Diggers");

  const playWin = async (winnerId: string, loserId: string, loserGoals: number) => {
    const snap = await (await request.get(`/api/tournaments/${slug}`)).json();
    const match = snap.matches.find(
      (m: { homeTeamId: string; awayTeamId: string }) =>
        (m.homeTeamId === winnerId && m.awayTeamId === loserId) ||
        (m.homeTeamId === loserId && m.awayTeamId === winnerId),
    );
    const res = await request.put(`/api/tournaments/${slug}/matches/${match.id}/result`, {
      data: {
        homeScore: match.homeTeamId === winnerId ? 10 : loserGoals,
        awayScore: match.homeTeamId === winnerId ? loserGoals : 10,
        expectedVersion: match.version,
        actor: "Ann",
      },
    });
    expect(res.ok()).toBe(true);
  };

  await playWin(rodRockets.id, spinCity.id, 4);
  await playWin(goalDiggers.id, spinCity.id, 6);

  const { screen, close } = await openScreen(browser, path);
  await expect(screen.getByText("Spin City").first()).toBeVisible();
  await expect(screen.getByText("2/6 played")).toBeVisible();

  // Scorekeeper opens Spin City from the Leaderboard -> TeamSheet -> Remove team.
  await page.goto(`${path}/admin`);
  await expect(page.getByText("2 of 6 played")).toBeVisible();
  await page.getByRole("button", { name: "Spin City — team details" }).click();
  const teamSheet = page.getByRole("dialog");
  await expect(teamSheet.getByText("Remove from tournament")).toBeVisible();
  await teamSheet.getByRole("button", { name: "Remove team" }).click();

  // Confirmation sheet shows exact impact preview and gates the danger button behind the checkbox.
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("heading", { name: "Remove Spin City?" })).toBeVisible();
  await expect(sheet.getByText("−6")).toBeVisible();
  await expect(sheet.getByText("Beat them 10–4")).toBeVisible();
  await expect(sheet.getByText("Beat them 10–6")).toBeVisible();
  await expect(sheet.getByText("-3 pts")).toHaveCount(2);

  const confirmButton = sheet.getByRole("button", { name: "Remove team" });
  await expect(confirmButton).toBeDisabled();

  await sheet.getByRole("button", { name: "Dropped out" }).click();
  await sheet.getByText(/I understand/).click();
  await expect(confirmButton).toBeEnabled();
  await confirmButton.click();

  await expect(page.getByRole("status").getByText("Spin City removed · 2 results voided")).toBeVisible();
  await expect(page.getByText("0 of 3 played")).toBeVisible();
  await expect(page.getByRole("button", { name: "Spin City — team details" })).toHaveCount(0);

  // TV screen updates automatically without a reload.
  await expect(screen.getByText("0/3 played")).toBeVisible({ timeout: 10_000 });
  await expect(screen.getByText("Spin City")).toHaveCount(0);
  await close();

  // Public history logs the removal and its reason.
  await page.getByRole("tab", { name: "History" }).filter({ visible: true }).first().click();
  await expect(page.getByText("Team removed · Spin City")).toBeVisible();
  await expect(page.getByText(/2 results voided \(6 pts removed\) · “Dropped out”/)).toBeVisible();

  // Remove one more team from the Teams tab, leaving 2 teams where further removal is disabled.
  await page.getByRole("tab", { name: "Teams" }).filter({ visible: true }).first().click();
  await page.getByRole("button", { name: "Remove Table Tamers" }).click();
  const secondSheet = page.getByRole("dialog");
  await expect(secondSheet.getByText(/nobody loses any points/i)).toBeVisible();
  await secondSheet.getByText(/I understand/).click();
  await secondSheet.getByRole("button", { name: "Remove team" }).click();

  await expect(page.getByRole("status").getByText("Table Tamers removed from the tournament")).toBeVisible();
  await expect(page.getByText("At least 2 teams are needed to keep playing.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Remove Rod Rockets" })).toBeDisabled();
});

test("deleting a tournament requires PIN auth, redirects to /tournaments, and updates open screens live", async ({
  page,
  browser,
  request,
}, testInfo) => {
  const name = `E2E delete ${testInfo.project.name} ${Date.now()}`;
  const path = await createManualTournament(page, name);
  const slug = path.replace(/^\/t\//, "");

  // Unauthenticated API requests are rejected with 401.
  const snap = await (await request.get(`/api/tournaments/${slug}`)).json();
  const unauthTeamDelete = await request.delete(`/api/tournaments/${slug}/teams/${snap.teams[0].id}`, {
    data: { expectedVersion: snap.tournament.version },
  });
  expect(unauthTeamDelete.status()).toBe(401);

  const unauthTournamentDelete = await request.delete(`/api/tournaments/${slug}`, {
    data: { expectedVersion: snap.tournament.version },
  });
  expect(unauthTournamentDelete.status()).toBe(401);

  // Open TV screen before deleting.
  const { screen, close } = await openScreen(browser, path);

  await page.getByRole("button", { name: "Delete tournament" }).click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByRole("heading", { name: `Delete ${name}?` })).toBeVisible();

  const deleteButton = sheet.getByRole("button", { name: "Delete tournament" });
  await expect(deleteButton).toBeDisabled();
  await sheet.getByText(/I understand/).click();
  await expect(deleteButton).toBeEnabled();
  await deleteButton.click();

  await page.waitForURL(/\/tournaments$/);
  await expect(page.getByRole("status").getByText(`${name} deleted`)).toBeVisible();
  await expect(page.getByRole("main").getByRole("heading", { name })).toHaveCount(0);

  // Open TV screen discovers deletion automatically.
  await expect(screen.getByText("This tournament was deleted.")).toBeVisible({ timeout: 10_000 });
  await close();

  // Also verify deletion during the sign-ups (registration) phase.
  const regName = `E2E delete reg ${testInfo.project.name} ${Date.now()}`;
  await createSignUpTournament(page, regName);
  await page.getByRole("button", { name: "Delete tournament" }).click();
  const regSheet = page.getByRole("dialog");
  await regSheet.getByText(/I understand/).click();
  await regSheet.getByRole("button", { name: "Delete tournament" }).click();

  await page.waitForURL(/\/tournaments$/);
  await expect(page.getByRole("status").getByText(`${regName} deleted`)).toBeVisible();
  await expect(page.getByRole("main").getByRole("heading", { name: regName })).toHaveCount(0);
});
