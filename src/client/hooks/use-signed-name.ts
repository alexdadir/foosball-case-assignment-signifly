"use client";

import { useCallback, useSyncExternalStore } from "react";

const KEY = "foosball:signed-name";
const listeners = new Set<() => void>();

function read(): string {
  try {
    return window.localStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

/**
 * The name this person last signed a score change with, remembered on the
 * device so they don't retype it. Not authentication — accountability that
 * shows up in the public history.
 */
export function useSignedName() {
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
