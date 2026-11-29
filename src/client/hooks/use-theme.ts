"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import {
  parseThemePreference,
  resolveTheme,
  THEME_COLORS,
  THEME_STORAGE_KEY,
  type Theme,
  type ThemePreference,
} from "@/client/theme";

type ThemeSnapshot = { theme: Theme; preference: ThemePreference };

const DARK_MEDIA = "(prefers-color-scheme: dark)";
const listeners = new Set<() => void>();

let cachedSnapshot: ThemeSnapshot | null = null;
let memoryPreference: ThemePreference | null = null;
let detachGlobals: (() => void) | null = null;

function readStoredPreference(): ThemePreference {
  try {
    return parseThemePreference(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return memoryPreference ?? "system";
  }
}

function readSystemPrefersDark(): boolean {
  return typeof window.matchMedia === "function" && window.matchMedia(DARK_MEDIA).matches;
}

function computeSnapshot(): ThemeSnapshot {
  const preference = readStoredPreference();
  const theme = resolveTheme(preference, readSystemPrefersDark());
  if (cachedSnapshot && cachedSnapshot.theme === theme && cachedSnapshot.preference === preference) {
    return cachedSnapshot;
  }
  cachedSnapshot = { theme, preference };
  return cachedSnapshot;
}

function syncDocument(snapshot: ThemeSnapshot) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = snapshot.theme;

  // Keep mobile browser chrome (status/address bar) matched to the active theme
  // even when the user overrides their OS preference.
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"][data-theme-override="true"]');
  if (snapshot.preference === "system") {
    meta?.remove();
    return;
  }
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.dataset.themeOverride = "true";
    document.head.appendChild(meta);
  }
  meta.content = THEME_COLORS[snapshot.theme];
}

function emit() {
  const next = computeSnapshot();
  syncDocument(next);
  listeners.forEach((listener) => listener());
}

function attachGlobals() {
  if (detachGlobals || typeof window === "undefined") return;
  const media = typeof window.matchMedia === "function" ? window.matchMedia(DARK_MEDIA) : null;
  const onMediaChange = () => {
    if (readStoredPreference() === "system") emit();
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === THEME_STORAGE_KEY) emit();
  };
  media?.addEventListener("change", onMediaChange);
  window.addEventListener("storage", onStorage);
  detachGlobals = () => {
    media?.removeEventListener("change", onMediaChange);
    window.removeEventListener("storage", onStorage);
    detachGlobals = null;
  };
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  attachGlobals();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) detachGlobals?.();
  };
}

function getClientSnapshot(): ThemeSnapshot {
  return computeSnapshot();
}

function getServerSnapshot(): null {
  return null;
}

function persistPreference(next: ThemePreference) {
  memoryPreference = next;
  try {
    if (next === "system") window.localStorage.removeItem(THEME_STORAGE_KEY);
    else window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Private mode / blocked storage — fall back to in-memory preference.
  }
  if (next === "system") {
    cachedSnapshot = { preference: "system", theme: resolveTheme("system", readSystemPrefersDark()) };
  } else {
    cachedSnapshot = { preference: next, theme: next };
  }
  syncDocument(cachedSnapshot);
  listeners.forEach((listener) => listener());
}

/**
 * Shared dark/light theme state: respects the OS preference until the user
 * picks one, persists across reloads, and stays in sync across open tabs.
 */
export function useTheme() {
  const snapshot = useSyncExternalStore(subscribe, getClientSnapshot, getServerSnapshot);

  useEffect(() => {
    if (snapshot) syncDocument(snapshot);
  }, [snapshot]);

  const setTheme = useCallback((next: ThemePreference) => {
    persistPreference(next);
  }, []);

  const toggle = useCallback(() => {
    const current = computeSnapshot().theme;
    persistPreference(current === "dark" ? "light" : "dark");
  }, []);

  return {
    /** Active theme (`null` during SSR before hydration). */
    theme: snapshot?.theme ?? null,
    preference: snapshot?.preference ?? null,
    setTheme,
    toggle,
  };
}
