"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

const noop = () => () => {};

/** The sign-up link people get in Slack: `/t/<slug>/join`, absolute once we know the origin. */
export function useJoinUrl(slug: string) {
  const origin = useSyncExternalStore(
    noop,
    () => window.location.origin,
    () => "",
  );
  return `${origin}/t/${slug}/join`;
}

/** Whether the OS share sheet is available (phones, Safari); decided after hydration. */
export function useCanNativeShare() {
  return useSyncExternalStore(
    noop,
    () => typeof navigator.share === "function",
    () => false,
  );
}

/** Copies text and remembers which button did it for a moment, for "Copied" feedback. */
export function useCopy<K extends string>() {
  const [copied, setCopied] = useState<K | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = useCallback(async (text: string, key: K) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setCopied(null), 2200);
      return true;
    } catch {
      // Clipboard blocked: the link stays visible to copy by hand.
      return false;
    }
  }, []);
  return { copied, copy };
}

export async function nativeShare(data: ShareData) {
  try {
    await navigator.share(data);
  } catch {
    // Cancelled by the user, or not allowed: nothing to do.
  }
}
