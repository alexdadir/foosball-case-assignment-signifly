import { ChangeStatusSchema } from "@/contracts";
import { container } from "@/server/container";
import { handle, json, parseBody, requestContext, requireAdmin } from "@/server/http";

export async function POST(request: Request, { params }: RouteContext<"/api/tournaments/[slug]/status">) {
  return handle(async () => {
    const { slug } = await params;
    await requireAdmin(slug);
    const input = await parseBody(request, ChangeStatusSchema);
    return json(await container().service.changeStatus(slug, input, requestContext(request)));
  });
}
