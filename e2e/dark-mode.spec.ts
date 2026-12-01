import { expect, test, type Locator } from "@playwright/test";

async function expectVisibleLogo(scope: Locator, variant: "black" | "white") {
  const other = variant === "black" ? "white" : "black";
  const active = scope.locator(`img[data-logo-variant="${variant}"]`);
  await expect(active).toBeVisible();
  await expect(active).toHaveAttribute("src", new RegExp(`signifly-logo-${variant}`));
  await expect
    .poll(() => active.evaluate((el) => (el as HTMLImageElement).complete && (el as HTMLImageElement).naturalWidth > 0))
    .toBe(true);
  const inactive = scope.locator(`img[data-logo-variant="${other}"]`);
  if ((await inactive.count()) > 0) {
    await expect(inactive).toBeHidden();
  }
}

test("toggles dark mode, persists across reloads and routes, and toggles back", async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: "light" });
  const page = await context.newPage();

  await page.goto("/t/autumn-cup-2026");
  const html = page.locator("html");
  const header = page.locator("header").first();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expectVisibleLogo(header, "black");

  const toggle = page.getByRole("switch", { name: /Switch to (dark|light) mode/ });
  await expect(toggle).toHaveAttribute("aria-checked", "false");

  // Switch to dark mode.
  await toggle.click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("body")).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await expectVisibleLogo(header, "white");

  // Persists across full reload and navigation.
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await expectVisibleLogo(header, "white");

  await page.goto("/t/new");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expectVisibleLogo(header, "white");

  // Switch back to light mode and confirm persistence.
  await toggle.click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expectVisibleLogo(header, "black");

  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expectVisibleLogo(header, "black");
  await context.close();
});

test("defaults to light even when the OS prefers dark, and respects a manual switch", async ({ browser }) => {
  const context = await browser.newContext({ colorScheme: "dark" });
  const page = await context.newPage();

  await page.goto("/t/autumn-cup-2026");
  const html = page.locator("html");
  const header = page.locator("header").first();
  const toggle = page.getByRole("switch", { name: /Switch to (dark|light) mode/ });

  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(toggle).toHaveAttribute("aria-checked", "false");
  await expectVisibleLogo(header, "black");

  // Manual switch to dark sticks across reloads.
  await toggle.click();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expectVisibleLogo(header, "white");
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expectVisibleLogo(header, "white");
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
  await expectVisibleLogo(screen, "white");
  await context.close();
});

test("leaving the info-screen hands the theme back to the web app", async ({ browser, isMobile }) => {
  test.skip(isMobile, "The Screen mode link is desktop-only.");
  const context = await browser.newContext({ colorScheme: "light" });
  const page = await context.newPage();
  const html = page.locator("html");
  const body = page.locator("body");

  await page.goto("/");
  await expect(html).toHaveAttribute("data-theme", "light");
  const appFontSize = await html.evaluate((el) => getComputedStyle(el).fontSize);

  // Client-side navigation: Cache Components keeps the screen route mounted, hidden in <Activity>, after we leave.
  await page.getByRole("link", { name: "Screen mode" }).click();
  await expect(page).toHaveURL(/\/screen$/);
  await expect(body).toHaveCSS("background-color", "rgb(0, 0, 0)");

  await page.goBack();
  await expect(page).toHaveURL(/\/$/);
  await expect(body).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(html).toHaveCSS("font-size", appFontSize);

  const toggle = page.getByRole("switch", { name: /Switch to (dark|light) mode/ });
  await toggle.click();
  await expect(body).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await toggle.click();
  await expect(body).toHaveCSS("background-color", "rgb(255, 255, 255)");

  // Returning to the preserved screen route puts TV mode back.
  await page.goForward();
  await expect(page).toHaveURL(/\/screen$/);
  await expect(body).toHaveCSS("background-color", "rgb(0, 0, 0)");
  await context.close();
});

test("the info-screen's back button returns to the tournament and leaves TV mode", async ({ browser, isMobile }) => {
  test.skip(isMobile, "The Screen mode link is desktop-only.");
  const context = await browser.newContext({ colorScheme: "light" });
  const page = await context.newPage();
  const body = page.locator("body");

  await page.goto("/t/autumn-cup-2026");
  await page.getByRole("link", { name: "Screen mode" }).click();
  await expect(page).toHaveURL(/\/t\/autumn-cup-2026\/screen$/);
  await expect(body).toHaveCSS("background-color", "rgb(0, 0, 0)");

  await page.getByRole("link", { name: "Back" }).filter({ visible: true }).click();
  await expect(page).toHaveURL(/\/t\/autumn-cup-2026$/);
  await expect(body).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await context.close();
});
