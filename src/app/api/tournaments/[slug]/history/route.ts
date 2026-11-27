import { connection } from "next/server";
import { container } from "@/server/container";
import { handle, json } from "@/server/http";

/** The audit log is public on purpose: transparency is what settles disputes. */
export async function GET(_request: Request, { params }: RouteContext<"/api/tournaments/[slug]/history">) {
  await connection();
  return handle(async () => {
    const { slug } = await params;
    return json(await container().service.history(slug));
  });
}
