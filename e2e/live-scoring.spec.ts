import { expect, test, type Page } from "@playwright/test";

/**
 * The core promise of the product, end to end: a scorekeeper enters a result
 * on their phone and every open screen updates by itself.
 */
test.describe.configure({ mode: "serial" });

async function createTournament(page: Page, name: string) {
  await page.goto("/t/new");
  await page.getByPlaceholder("e.g. Winter Cup 2026").fill(name);
  const teamNames = page.getByPlaceholder("Team name", { exact: true });
  const players = page.getByPlaceholder("Name", { exact: true });
  const teams = [
    ["Rod Rockets", "Ann", "Bo"],
    ["Goal Diggers", "Cy", "Di"],
    ["Spin City", "Ed", "Flo"],
    ["Table Tamers", "Gus", "Hal"],
  ];
  for (const [i, [team, p1, p2]] of teams.entries()) {
    await teamNames.nth(i).fill(team);
    await players.nth(i * 2).fill(p1);
    await players.nth(i * 2 + 1).fill(p2);
  }
  await page.getByPlaceholder("••••").fill("2468");
  await page.getByRole("button", { name: "Create tournament" }).click();
  await page.waitForURL(/\/t\/[a-z0-9-]+\/admin$/);
  return new URL(page.url()).pathname.replace(/\/admin$/, "");
}

test("a result entered by the scorekeeper appears on every screen", async ({ page, browser }, testInfo) => {
  const path = await createTournament(page, `E2E ${testInfo.project.name} ${Date.now()}`);

  // A second, independent browser context plays the info-screen by the table.
  const screenContext = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const screen = await screenContext.newPage();
  await screen.goto(`${path}/screen`);
  await expect(screen.getByText("Live", { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(screen.getByText("No results yet")).toBeVisible();

  // Scorekeeper: two taps (winner, loser's goals) and confirm.
  await page.getByRole("button", { name: "Enter result" }).first().click();
  const sheet = page.getByRole("dialog");
  await expect(sheet.getByText("Who won?")).toBeVisible();
  await sheet.getByRole("button", { name: /Rod Rockets/ }).click();
  await sheet.getByRole("button", { name: "7", exact: true }).click();
  await expect(sheet.getByText(/Rod Rockets win/)).toBeVisible();
  await sheet.getByRole("button", { name: "Save result" }).click();
  await expect(page.getByText(/^Saved ·/)).toBeVisible();

  // The screen updates without a reload: announcement + latest result.
  await expect(screen.getByText("Rod Rockets win")).toBeVisible({ timeout: 10_000 });
  await expect(screen.getByLabel(/Rod Rockets 10, .* 7 — win/).first()).toBeVisible();

  // Undo puts it back everywhere.
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(screen.getByText("No results yet")).toBeVisible({ timeout: 10_000 });

  await screenContext.close();
});

test("spectators cannot change results", async ({ page, request }) => {
  await page.goto("/t/autumn-cup-2026");
  await expect(page.getByRole("button", { name: "Enter result" })).toHaveCount(0);
  const snapshot = await (await request.get("/api/tournaments/autumn-cup-2026")).json();
  const response = await request.put(`/api/tournaments/autumn-cup-2026/matches/${snapshot.matches[0].id}/result`, {
    data: { homeScore: 10, awayScore: 0, expectedVersion: snapshot.matches[0].version },
  });
  expect(response.status()).toBe(401);
});

test("the admin page asks for the PIN and rejects a wrong one", async ({ page }) => {
  await page.goto("/t/autumn-cup-2026/admin");
  await expect(page.getByText("Enter the tournament PIN")).toBeVisible();
  await page.getByPlaceholder("••••").fill("9999");
  await page.getByRole("button", { name: "Unlock" }).click();
  await expect(page.getByText("That PIN doesn't match this tournament.")).toBeVisible();
});
