import "server-only";
import { cookies } from "next/headers";
import { MAX_PLAYERS, MAX_TEAMS } from "@/domain";
import { seal, signedCookieOptions, unseal } from "./signing";

/**
 * Which teams (or, for a random draw, which players) this browser signed up.
 * There are no accounts, so the browser you signed up from is the key to
 * editing or withdrawing your own entry. The cookie is signed and httpOnly,
 * so it can't be forged from the page; the scorekeeper can always manage
 * every entry.
 */
const MAX_AGE_SECONDS = 60 * 60 * 24 * 90;

function claims(prefix: string, limit: number) {
  const cookieName = (slug: string) => `${prefix}${slug}`;
  // Slugs are [a-z0-9-] and ids are UUIDs, so "~" and "_" never clash; neither needs cookie escaping.
  const encode = (slug: string, ids: string[]) => seal(`${slug}~${ids.join("_")}`);

  async function claimed(slug: string): Promise<string[]> {
    const payload = unseal((await cookies()).get(cookieName(slug))?.value);
    if (!payload) return [];
    const [tokenSlug, ids] = payload.split("~");
    return tokenSlug === slug && ids ? ids.split("_") : [];
  }

  async function write(slug: string, ids: string[]) {
    const jar = await cookies();
    if (ids.length === 0) jar.delete(cookieName(slug));
    else jar.set(cookieName(slug), encode(slug, ids), { ...signedCookieOptions, maxAge: MAX_AGE_SECONDS });
  }

  return {
    claimed,
    owns: async (slug: string, id: string) => (await claimed(slug)).includes(id),
    claim: async (slug: string, id: string) =>
      write(slug, [...(await claimed(slug)).filter((x) => x !== id), id].slice(-limit)),
    release: async (slug: string, id: string) => write(slug, (await claimed(slug)).filter((x) => x !== id)),
    clear: async (slug: string) => (await cookies()).delete(cookieName(slug)),
  };
}

const teams = claims("fb_teams_", MAX_TEAMS);
const players = claims("fb_players_", MAX_PLAYERS);

export const claimedTeams = teams.claimed;
export const ownsTeam = teams.owns;
export const claimTeam = teams.claim;
export const releaseTeam = teams.release;

export const claimedPlayers = players.claimed;
export const ownsPlayer = players.owns;
export const claimPlayer = players.claim;
export const releasePlayer = players.release;

/** Forget every entry this browser signed up for a tournament (it was deleted). */
export async function clearTeamClaims(slug: string) {
  await Promise.all([teams.clear(slug), players.clear(slug)]);
}
