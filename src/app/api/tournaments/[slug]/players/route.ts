import { RegisterPlayersSchema, type RegisteredPlayers } from "@/contracts";
import { claimPlayer } from "@/server/auth/team-claims";
import { container } from "@/server/container";
import { handle, json, parseBody, requestContext, requireAdmin } from "@/server/http";

type Context = RouteContext<"/api/tournaments/[slug]/players">;

/**
 * Join the list for a random draw. Anyone while sign-ups are open (one name);
 * this browser then holds a signed claim that lets it withdraw again. The
 * scorekeeper can add several names at once, also after the deadline.
 */
export async function POST(request: Request, { params }: Context) {
  return handle(async () => {
    const { slug } = await params;
    const { byScorekeeper = false, names } = await parseBody(request, RegisterPlayersSchema);
    if (byScorekeeper) await requireAdmin(slug);
    const { snapshot, players } = await container().service.registerPlayers(slug, names, requestContext(request), {
      byScorekeeper,
    });
    if (!byScorekeeper) await Promise.all(players.map((p) => claimPlayer(slug, p.id)));
    return json({ snapshot, playerIds: players.map((p) => p.id) } satisfies RegisteredPlayers, { status: 201 });
  });
}
