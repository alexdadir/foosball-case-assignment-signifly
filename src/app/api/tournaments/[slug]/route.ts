import { connection } from "next/server";
import { DeleteTournamentSchema } from "@/contracts";
import { endAdminSession } from "@/server/auth/admin-session";
import { clearTeamClaims } from "@/server/auth/team-claims";
import { container } from "@/server/container";
import { handle, json, parseBody, requireAdmin } from "@/server/http";

type Context = RouteContext<"/api/tournaments/[slug]">;

export async function GET(_request: Request, { params }: Context) {
  await connection();
  return handle(async () => {
    const { slug } = await params;
    return json(await container().service.getSnapshot(slug));
  });
}

/** Permanently delete a tournament in any phase (scorekeeper only). */
export async function DELETE(request: Request, { params }: Context) {
  return handle(async () => {
    const { slug } = await params;
    await requireAdmin(slug);
    const input = await parseBody(request, DeleteTournamentSchema);
    await container().service.deleteTournament(slug, input);
    await Promise.all([endAdminSession(slug), clearTeamClaims(slug)]);
    return json({ deleted: true });
  });
}
