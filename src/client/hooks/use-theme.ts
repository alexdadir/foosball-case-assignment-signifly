"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { DEFAULT_THEME, parseTheme, THEME_COLORS, THEME_STORAGE_KEY, type Theme } from "@/client/theme";

const listeners = new Set<() => void>();

let memoryTheme: Theme | null = null;
let detachGlobals: (() => void) | null = null;

function readStoredTheme(): Theme {
  try {
    return parseTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
  } catch {
    return memoryTheme ?? DEFAULT_THEME;
  }
}

function syncDocument(theme: Theme) {
  if (typeof document === "undefined") return;
  document.documentElement.dataset.theme = theme;

  // Keep mobile browser chrome (status/address bar) matched to the active theme.
  let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"][data-theme-override="true"]');
  if (!meta) {
    meta = document.createElement("meta");
    meta.name = "theme-color";
    meta.dataset.themeOverride = "true";
    document.head.appendChild(meta);
  }
  meta.content = THEME_COLORS[theme];
}

function emit() {
  syncDocument(readStoredTheme());
  listeners.forEach((listener) => listener());
}

function attachGlobals() {
  if (detachGlobals || typeof window === "undefined") return;
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key === THEME_STORAGE_KEY) emit();
  };
  window.addEventListener("storage", onStorage);
  detachGlobals = () => {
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

function getServerSnapshot(): null {
  return null;
}

function persistTheme(next: Theme) {
  memoryTheme = next;
  try {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
  } catch {
    // Private mode / blocked storage — fall back to the in-memory choice.
  }
  syncDocument(next);
  listeners.forEach((listener) => listener());
}

/**
 * Shared light/dark theme state: light by default, persists the user's choice
 * across reloads, and stays in sync across open tabs.
 */
export function useTheme() {
  const theme = useSyncExternalStore(subscribe, readStoredTheme, getServerSnapshot);

  useEffect(() => {
    if (theme) syncDocument(theme);
  }, [theme]);

  const setTheme = useCallback((next: Theme) => {
    persistTheme(next);
  }, []);

  const toggle = useCallback(() => {
    persistTheme(readStoredTheme() === "dark" ? "light" : "dark");
  }, []);

  return {
    /** Active theme (`null` during SSR before hydration). */
    theme,
    setTheme,
    toggle,
  };
}
