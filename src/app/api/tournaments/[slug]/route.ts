import { connection } from "next/server";
import { container } from "@/server/container";
import { handle, json } from "@/server/http";

export async function GET(_request: Request, { params }: RouteContext<"/api/tournaments/[slug]">) {
  await connection();
  return handle(async () => {
    const { slug } = await params;
    return json(await container().service.getSnapshot(slug));
  });
}
