/**
 * Theme storage, resolution, and the tiny pre-paint script injected into
 * `<head>` so the right theme is active before first paint (zero flash).
 *
 * Kept out of `"use client"` modules so Server Components (like `RootLayout`)
 * can import `THEME_INIT_SCRIPT` directly.
 */

export type Theme = "light" | "dark";
export type ThemePreference = Theme | "system";

export const THEME_STORAGE_KEY = "foosball:theme";

export const THEME_COLORS: Record<Theme, string> = {
  light: "#ffffff",
  dark: "#000000",
};

export function parseThemePreference(raw: string | null | undefined): ThemePreference {
  return raw === "light" || raw === "dark" ? raw : "system";
}

export function resolveTheme(preference: ThemePreference, systemPrefersDark: boolean): Theme {
  if (preference === "light" || preference === "dark") return preference;
  return systemPrefersDark ? "dark" : "light";
}

/**
 * Synchronous pre-paint initializer for `<head>`. Sets `data-theme` on `<html>`
 * from `localStorage` (falling back to `prefers-color-scheme`) before `<body>`
 * parses, avoiding any flash of the wrong theme.
 */
export const THEME_INIT_SCRIPT = `(function(){var s=null;try{s=localStorage.getItem(${JSON.stringify(THEME_STORAGE_KEY)});}catch(e){}var d=s==="dark"||(s!=="light"&&typeof matchMedia==="function"&&matchMedia("(prefers-color-scheme: dark)").matches);document.documentElement.dataset.theme=d?"dark":"light";})();`;
