import { connection } from "next/server";
import { CreateTournamentSchema } from "@/contracts";
import { startAdminSession } from "@/server/auth/admin-session";
import { container } from "@/server/container";
import { handle, json, parseBody } from "@/server/http";

export async function GET() {
  await connection();
  return handle(async () => json(await container().service.listSummaries()));
}

export async function POST(request: Request) {
  return handle(async () => {
    const input = await parseBody(request, CreateTournamentSchema);
    const snapshot = await container().service.createTournament(input);
    // Whoever creates the tournament is its first scorekeeper.
    await startAdminSession(snapshot.tournament.slug);
    return json({ slug: snapshot.tournament.slug }, { status: 201 });
  });
}
