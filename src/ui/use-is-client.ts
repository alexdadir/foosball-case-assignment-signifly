"use client";

import { useSyncExternalStore } from "react";

const noop = () => () => {};

/**
 * False on the server and during hydration, true right after. For values
 * that depend on the viewer's machine (time zone, `navigator.share`), so the
 * server never renders a guess that hydration would have to keep.
 */
export function useIsClient() {
  return useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
}

/**
 * The current time, ticking every `intervalMs`, or null on the server and
 * during hydration. Unlike reading the clock in render, this is safe in
 * statically prerendered pages, and never renders the server's time zone.
 */
export function useClientNow(intervalMs = 30_000): number | null {
  return useSyncExternalStore(
    (onTick) => {
      const id = setInterval(onTick, intervalMs);
      return () => clearInterval(id);
    },
    // Rounded to the tick, so the snapshot is stable between ticks.
    () => Math.floor(Date.now() / intervalMs) * intervalMs,
    () => null,
  );
}
