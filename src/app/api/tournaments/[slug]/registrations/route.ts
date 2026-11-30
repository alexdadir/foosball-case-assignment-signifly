import { RegisterTeamSchema, type RegisteredTeam } from "@/contracts";
import { claimTeam } from "@/server/auth/team-claims";
import { container } from "@/server/container";
import { handle, json, parseBody, requestContext, requireAdmin } from "@/server/http";

type Context = RouteContext<"/api/tournaments/[slug]/registrations">;

/**
 * Sign a team up. Open to anyone while sign-ups are open; this browser then
 * holds a signed claim that lets it edit or withdraw the team. The
 * scorekeeper can add teams too (also after the deadline).
 */
export async function POST(request: Request, { params }: Context) {
  return handle(async () => {
    const { slug } = await params;
    const { byScorekeeper = false, ...entry } = await parseBody(request, RegisterTeamSchema);
    if (byScorekeeper) await requireAdmin(slug);
    const { snapshot, team } = await container().service.registerTeam(slug, entry, requestContext(request), {
      byScorekeeper,
    });
    if (!byScorekeeper) await claimTeam(slug, team.id);
    return json({ snapshot, teamId: team.id } satisfies RegisteredTeam, { status: 201 });
  });
}
