/**
 * Cookie names and parsing shared by the server (first paint) and the
 * browser (`usePlayer`). Kept out of the "use client" hook module so server
 * components can call it.
 */
export type PlayerChoice = { teamId: string; player: string } | "watching" | null;

export const playerCookie = (slug: string) => `fb_player_${slug}`;

/** The tournament the homepage opens: the one this browser looked at last. */
export const LAST_TOURNAMENT_COOKIE = "fb_last";

export function parsePlayerChoice(raw: string | undefined | null): PlayerChoice {
  if (!raw) return null;
  try {
    const value = JSON.parse(safeDecode(raw)) as unknown;
    if (value === "watching") return "watching";
    if (value && typeof value === "object" && "teamId" in value && "player" in value) {
      const { teamId, player } = value as Record<string, unknown>;
      if (typeof teamId === "string" && typeof player === "string") return { teamId, player };
    }
  } catch {
    // Ignore a malformed cookie — the player just picks again.
  }
  return null;
}

export function encodePlayerChoice(choice: Exclude<PlayerChoice, null>): string {
  return encodeURIComponent(JSON.stringify(choice === "watching" ? "watching" : { teamId: choice.teamId, player: choice.player }));
}

function safeDecode(raw: string) {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}
