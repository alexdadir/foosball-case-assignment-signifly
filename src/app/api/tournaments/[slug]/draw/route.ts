import { DrawTeamsSchema } from "@/contracts";
import { container } from "@/server/container";
import { handle, json, parseBody, requestContext, requireAdmin } from "@/server/http";

/** Lock in the random teams and start the tournament (scorekeeper only). */
export async function POST(request: Request, { params }: RouteContext<"/api/tournaments/[slug]/draw">) {
  return handle(async () => {
    const { slug } = await params;
    await requireAdmin(slug);
    const input = await parseBody(request, DrawTeamsSchema);
    return json(await container().service.drawTeams(slug, input, requestContext(request)));
  });
}
