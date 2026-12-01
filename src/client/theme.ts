/**
 * Theme storage, resolution, and the tiny pre-paint script injected into
 * `<head>` so the right theme is active before first paint (zero flash).
 *
 * Light is the default for everyone; dark only applies once someone picks it
 * with the toggle. The OS colour-scheme setting is deliberately ignored.
 *
 * Kept out of `"use client"` modules so Server Components (like `RootLayout`)
 * can import `THEME_INIT_SCRIPT` directly.
 */

export type Theme = "light" | "dark";

export const DEFAULT_THEME: Theme = "light";

export const THEME_STORAGE_KEY = "foosball:theme";

export const THEME_COLORS: Record<Theme, string> = {
  light: "#ffffff",
  dark: "#000000",
};

/** Anything other than an explicit "dark" falls back to the light default. */
export function parseTheme(raw: string | null | undefined): Theme {
  return raw === "dark" ? "dark" : DEFAULT_THEME;
}

/**
 * Synchronous pre-paint initializer for `<head>`. Sets `data-theme` on `<html>`
 * from `localStorage` (falling back to light) before `<body>` parses, avoiding
 * any flash of the wrong theme.
 */
export const THEME_INIT_SCRIPT = `(function(){var s=null;try{s=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});}catch(e){}document.documentElement.dataset.theme=s==="dark"?"dark":"light";})();`;
