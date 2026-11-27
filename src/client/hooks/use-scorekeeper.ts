"use client";

import { useCallback, useSyncExternalStore } from "react";

const KEY = "foosball:scorekeeper";
const listeners = new Set<() => void>();

function read(): string {
  try {
    return window.localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

/**
 * Optional name the scorekeeper signs their entries with. Not authentication —
 * just accountability that shows up in the public history.
 */
export function useScorekeeperName() {
  const name = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    read,
    () => "",
  );
  const setName = useCallback((value: string) => {
    try {
      window.localStorage.setItem(KEY, value.trim().slice(0, 40));
    } catch {
      // Private mode etc. — the name is a convenience only.
    }
    listeners.forEach((l) => l());
  }, []);
  return [name, setName] as const;
}
