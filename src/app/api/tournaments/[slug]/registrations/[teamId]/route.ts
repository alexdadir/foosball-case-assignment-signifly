import { UpdateTeamEntrySchema, WithdrawTeamSchema } from "@/contracts";
import { authorizeTeamChange } from "@/server/auth/session";
import { releaseTeam } from "@/server/auth/team-claims";
import { container } from "@/server/container";
import { handle, json, parseBody, parseOptionalBody, requestContext } from "@/server/http";

type Context = RouteContext<"/api/tournaments/[slug]/registrations/[teamId]">;

/** Change a team's entry during sign-ups: the browser that signed it up, or the scorekeeper. */
export async function PUT(request: Request, { params }: Context) {
  return handle(async () => {
    const { slug, teamId } = await params;
    const { actor, ...entry } = await parseBody(request, UpdateTeamEntrySchema);
    const who = await authorizeTeamChange(slug, teamId, actor);
    return json(
      await container().service.updateTeamEntry(slug, teamId, entry, requestContext(request), { actor: who.actor }),
    );
  });
}

/** Withdraw a team during sign-ups; its spot opens up again. */
export async function DELETE(request: Request, { params }: Context) {
  return handle(async () => {
    const { slug, teamId } = await params;
    const { actor } = await parseOptionalBody(request, WithdrawTeamSchema);
    const who = await authorizeTeamChange(slug, teamId, actor);
    const snapshot = await container().service.withdrawTeam(slug, teamId, requestContext(request), {
      actor: who.actor,
    });
    if (who.owner) await releaseTeam(slug, teamId);
    return json(snapshot);
  });
}
