import { SignUpSettingsSchema } from "@/contracts";
import { container } from "@/server/container";
import { handle, json, parseBody, requireAdmin } from "@/server/http";

/** The scorekeeper sets the sign-up deadline and the number of spots. */
export async function PUT(request: Request, { params }: RouteContext<"/api/tournaments/[slug]/registration">) {
  return handle(async () => {
    const { slug } = await params;
    await requireAdmin(slug);
    const input = await parseBody(request, SignUpSettingsSchema);
    return json(await container().service.updateSignUps(slug, input));
  });
}
