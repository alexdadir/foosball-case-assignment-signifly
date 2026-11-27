import { ClearResultSchema, RecordResultSchema } from "@/contracts";
import { container } from "@/server/container";
import { handle, json, parseBody, requestContext, requireAdmin } from "@/server/http";

type Context = RouteContext<"/api/tournaments/[slug]/matches/[matchId]/result">;

export async function PUT(request: Request, { params }: Context) {
  return handle(async () => {
    const { slug, matchId } = await params;
    await requireAdmin(slug);
    const input = await parseBody(request, RecordResultSchema);
    return json(await container().service.recordResult(slug, matchId, input, requestContext(request)));
  });
}

export async function DELETE(request: Request, { params }: Context) {
  return handle(async () => {
    const { slug, matchId } = await params;
    await requireAdmin(slug);
    const input = await parseBody(request, ClearResultSchema);
    return json(await container().service.clearResult(slug, matchId, input, requestContext(request)));
  });
}
