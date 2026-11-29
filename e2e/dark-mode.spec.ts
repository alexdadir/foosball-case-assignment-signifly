import { expect, test } from "@playwright/test";

test("toggles dark mode, persists across reloads and routes, and toggles back", async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: "light" });
  const page = await context.newPage();

  await page.goto("/t/autumn-cup-2026");
  const html = page.locator("html");
  await expect(html).toHaveAttribute("data-theme", "light");

  const toggle = page.getByRole("switch", { name: /Switch to (dark|light) mode/ });
  await expect(toggle).toHaveAttribute("aria-checked", "false");

  // Switch to dark mode.
  await toggle.click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(0, 0, 0)");

  // Persists across full reload and navigation.
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(toggle).toHaveAttribute("aria-checked", "true");

  await page.goto("/t/new");
  await expect(html).toHaveAttribute("data-theme", "dark");

  // Switch back to light mode and confirm persistence.
  await toggle.click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(toggle).toHaveAttribute("aria-checked", "false");

  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
  await context.close();
});

test("follows OS dark preference by default and respects manual override", async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: "dark" });
  const page = await context.newPage();

  await page.goto("/t/autumn-cup-2026");
  const html = page.locator("html");
  const toggle = page.getByRole("switch", { name: /Switch to (dark|light) mode/ });

  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(toggle).toHaveAttribute("aria-checked", "true");

  // Manual switch to light overrides OS preference across reloads.
  await toggle.click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
  await context.close();
});

test("keeps info-screen dark even when the web app is set to light mode", async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: "light" });
  const page = await context.newPage();

  await page.goto("/t/autumn-cup-2026");
  await page.evaluate(() => window.localStorage.setItem("foosball:theme", "light"));
  await page.goto("/t/autumn-cup-2026/screen");

  await expect(page.getByText("Standings")).toBeVisible();
  const screen = page.locator("[data-screen]").filter({ visible: true });
  await expect(screen).toHaveAttribute("data-theme", "dark");
  await expect(screen).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await context.close();
});
