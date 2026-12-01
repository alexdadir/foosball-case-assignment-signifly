import "server-only";
import type { SessionInfo } from "@/contracts";
import { AppError } from "../errors";
import { isAdmin } from "./admin-session";
import { claimedPlayers, claimedTeams, ownsPlayer, ownsTeam } from "./team-claims";

/** Everything this browser may do in one tournament, for first paint and the session endpoint. */
export async function sessionInfo(slug: string): Promise<SessionInfo> {
  const [admin, teamIds, playerIds] = await Promise.all([isAdmin(slug), claimedTeams(slug), claimedPlayers(slug)]);
  return { isAdmin: admin, teamIds, playerIds };
}

export const SCOREKEEPER = "Scorekeeper";

/**
 * A team's entry can be changed by the browser that signed it up, or by the
 * scorekeeper. Returns who to log the change as: the given name for the
 * team's own browser (the use-case falls back to its first player), or the
 * scorekeeper role.
 */
export async function authorizeTeamChange(slug: string, teamId: string, actor: string | undefined) {
  if (await ownsTeam(slug, teamId)) return { actor: actor?.trim() || null, owner: true };
  if (await isAdmin(slug)) return { actor: SCOREKEEPER, owner: false };
  throw new AppError(
    "unauthorized",
    "Only the person who signed this team up, or the scorekeeper, can change it.",
  );
}

/** Like `authorizeTeamChange`, for a player on the list for a random draw. */
export async function authorizePlayerChange(slug: string, playerId: string, actor: string | undefined) {
  if (await ownsPlayer(slug, playerId)) return { actor: actor?.trim() || null, owner: true };
  if (await isAdmin(slug)) return { actor: SCOREKEEPER, owner: false };
  throw new AppError("unauthorized", "Only the person who signed up, or the scorekeeper, can take a name off the list.");
}
