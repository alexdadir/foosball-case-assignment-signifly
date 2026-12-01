import { RemoveTeamSchema, RenameTeamSchema } from "@/contracts";
import { container } from "@/server/container";
import { handle, json, parseBody, requestContext, requireAdmin } from "@/server/http";

type Context = RouteContext<"/api/tournaments/[slug]/teams/[teamId]">;

/** Name a team (or reset it to its players' names). Open to everyone, signed and logged. */
export async function PUT(request: Request, { params }: Context) {
  return handle(async () => {
    const { slug, teamId } = await params;
    const input = await parseBody(request, RenameTeamSchema);
    return json(await container().service.renameTeam(slug, teamId, input, requestContext(request)));
  });
}

/** Remove a team from an active tournament (scorekeeper only). Voids its matches and points. */
export async function DELETE(request: Request, { params }: Context) {
  return handle(async () => {
    const { slug, teamId } = await params;
    await requireAdmin(slug);
    const input = await parseBody(request, RemoveTeamSchema);
    return json(await container().service.removeTeam(slug, teamId, input, requestContext(request)));
  });
}
