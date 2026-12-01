import { WithdrawPlayerSchema } from "@/contracts";
import { authorizePlayerChange } from "@/server/auth/session";
import { releasePlayer } from "@/server/auth/team-claims";
import { container } from "@/server/container";
import { handle, json, parseOptionalBody, requestContext } from "@/server/http";

type Context = RouteContext<"/api/tournaments/[slug]/players/[playerId]">;

/** Take a name off the draw list: the browser that signed it up, or the scorekeeper. */
export async function DELETE(request: Request, { params }: Context) {
  return handle(async () => {
    const { slug, playerId } = await params;
    const { actor } = await parseOptionalBody(request, WithdrawPlayerSchema);
    const who = await authorizePlayerChange(slug, playerId, actor);
    const snapshot = await container().service.withdrawPlayer(slug, playerId, requestContext(request), {
      actor: who.actor,
    });
    if (who.owner) await releasePlayer(slug, playerId);
    return json(snapshot);
  });
}
