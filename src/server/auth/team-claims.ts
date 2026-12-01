import "server-only";
import { cookies } from "next/headers";
import { MAX_TEAMS } from "@/domain";
import { seal, signedCookieOptions, unseal } from "./signing";

/**
 * Which teams this browser signed up. There are no accounts, so the browser
 * you signed up from is the key to editing or withdrawing your own entry.
 * The cookie is signed and httpOnly, so it can't be forged from the page;
 * the scorekeeper can always manage every team.
 */
const MAX_AGE_SECONDS = 60 * 60 * 24 * 90;

const cookieName = (slug: string) => `fb_teams_${slug}`;
// Slugs are [a-z0-9-] and ids are UUIDs, so "~" and "_" never clash; neither needs cookie escaping.
const encode = (slug: string, teamIds: string[]) => seal(`${slug}~${teamIds.join("_")}`);

export async function claimedTeams(slug: string): Promise<string[]> {
  const payload = unseal((await cookies()).get(cookieName(slug))?.value);
  if (!payload) return [];
  const [tokenSlug, ids] = payload.split("~");
  return tokenSlug === slug && ids ? ids.split("_") : [];
}

export async function ownsTeam(slug: string, teamId: string) {
  return (await claimedTeams(slug)).includes(teamId);
}

export async function claimTeam(slug: string, teamId: string) {
  const teamIds = [...(await claimedTeams(slug)).filter((id) => id !== teamId), teamId].slice(-MAX_TEAMS);
  (await cookies()).set(cookieName(slug), encode(slug, teamIds), { ...signedCookieOptions, maxAge: MAX_AGE_SECONDS });
}

export async function releaseTeam(slug: string, teamId: string) {
  const teamIds = (await claimedTeams(slug)).filter((id) => id !== teamId);
  const jar = await cookies();
  if (teamIds.length === 0) jar.delete(cookieName(slug));
  else jar.set(cookieName(slug), encode(slug, teamIds), { ...signedCookieOptions, maxAge: MAX_AGE_SECONDS });
}

export async function clearTeamClaims(slug: string) {
  (await cookies()).delete(cookieName(slug));
}
