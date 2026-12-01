"use client";

/**
 * Info-screens are read from 3–5 m away: scale the whole system up and stay
 * dark whatever the viewer's theme toggle says. It targets `<html>` itself so
 * the rem scale, the body background and portals (toasts) all follow.
 *
 * Unlayered on purpose: it outranks the base-layer theme tokens on `<html>`,
 * including `[data-theme="light"]` set by the toggle.
 */
const SCREEN_MODE_CSS = `:root {
  font-size: clamp(14px, 1.05vw, 44px);
  --theme-bg: var(--color-black);
  --theme-text: var(--color-white);
  --theme-line: var(--color-dark-3);
  --theme-muted: #979ba3;
  --theme-surface: var(--color-dark-1);
  --theme-surface-2: var(--color-dark-2);
  color-scheme: dark;
}`;

/**
 * With `cacheComponents`, leaving a route doesn't unmount it: Next hides it in
 * React's `<Activity>` (`display: none`) and its DOM stays in the document. A
 * global `:root:has([data-screen])` rule therefore kept matching after leaving
 * the screen, locking every page dark and turning the theme toggle into a
 * no-op. React detaches refs when Activity hides a subtree and re-attaches them
 * when it's shown, so the sheet is switched off and on with the route.
 */
function enableWhileVisible(style: HTMLStyleElement | null) {
  if (!style) return;
  style.media = "";
  return () => {
    style.media = "not all";
  };
}

/** Puts the document into TV mode while the screen route is the visible one. */
export function ScreenMode() {
  return <style ref={enableWhileVisible}>{SCREEN_MODE_CSS}</style>;
}
