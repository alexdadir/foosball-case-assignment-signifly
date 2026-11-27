"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import type { Team } from "@/domain";
import {
  encodePlayerChoice,
  LAST_TOURNAMENT_COOKIE,
  parsePlayerChoice,
  playerCookie,
  type PlayerChoice,
} from "../player-cookie";

/**
 * "Who are you?" — a player picks their name from the roster. No account,
 * no password: it only personalises the page (your next match, your
 * standing) and says which team a report is for. Honesty comes from the
 * other team having to agree, not from this.
 *
 * Stored in a plain cookie per tournament so the server can render the
 * personalised dashboard on first paint, without a flash of "Who are you?".
 */
export type Player = { team: Team; name: string };
export { LAST_TOURNAMENT_COOKIE, parsePlayerChoice, playerCookie, type PlayerChoice };

const ONE_YEAR = 60 * 60 * 24 * 365;

const listeners = new Set<() => void>();

function readCookie(name: string): string | null {
  const match = document.cookie.split("; ").find((c) => c.startsWith(`${name}=`));
  return match ? match.slice(name.length + 1) : null;
}

function writeCookie(name: string, value: string | null) {
  document.cookie = value
    ? `${name}=${value}; path=/; max-age=${ONE_YEAR}; samesite=lax`
    : `${name}=; path=/; max-age=0; samesite=lax`;
  listeners.forEach((l) => l());
}

export function usePlayer(slug: string, teams: Team[], initial: PlayerChoice) {
  const name = playerCookie(slug);
  const initialRaw = initial ? encodePlayerChoice(initial) : null;
  const raw = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => readCookie(name),
    () => initialRaw,
  );

  // Remember this tournament, so the homepage opens it next time.
  useEffect(() => writeCookie(LAST_TOURNAMENT_COOKIE, encodeURIComponent(slug)), [slug]);

  const choice = parsePlayerChoice(raw);
  const me = useMemo<Player | null>(() => {
    if (!choice || choice === "watching") return null;
    const team = teams.find((t) => t.id === choice.teamId);
    // The roster is the source of truth; a stale cookie (renamed player) is ignored.
    const player = team?.members.find((m) => m === choice.player);
    return team && player ? { team, name: player } : null;
  }, [choice, teams]);

  const choose = useCallback(
    (teamId: string, player: string) => writeCookie(name, encodePlayerChoice({ teamId, player })),
    [name],
  );
  const watch = useCallback(() => writeCookie(name, encodePlayerChoice("watching")), [name]);
  const forget = useCallback(() => writeCookie(name, null), [name]);

  return { me, watching: choice === "watching", choose, watch, forget };
}

export type PlayerSession = ReturnType<typeof usePlayer>;
