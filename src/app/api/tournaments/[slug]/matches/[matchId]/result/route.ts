import { ClearResultSchema, RecordResultSchema } from "@/contracts";
import { container } from "@/server/container";
import { handle, json, parseBody, requestContext } from "@/server/http";

type Context = RouteContext<"/api/tournaments/[slug]/matches/[matchId]/result">;

export async function PUT(request: Request, { params }: Context) {
  return handle(async () => {
    const { slug, matchId } = await params;
    // Open to everyone on purpose: the schema requires a name, the use-case
    // requires a reason for changes, and every change is public.
    const input = await parseBody(request, RecordResultSchema);
    return json(await container().service.recordResult(slug, matchId, input, requestContext(request)));
  });
}

export async function DELETE(request: Request, { params }: Context) {
  return handle(async () => {
    const { slug, matchId } = await params;
    const input = await parseBody(request, ClearResultSchema);
    return json(await container().service.clearResult(slug, matchId, input, requestContext(request)));
  });
}
