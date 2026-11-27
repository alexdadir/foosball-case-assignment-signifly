import { connection } from "next/server";
import { container } from "@/server/container";

/**
 * Server-Sent Events stream used when Supabase Realtime isn't configured
 * (local development / zero-config demo). Pushes `{ slug, version }` only.
 */
export async function GET(request: Request, { params }: RouteContext<"/api/tournaments/[slug]/events">) {
  await connection();
  const { slug } = await params;
  const { subscribe } = container();
  if (!subscribe) {
    return new Response("Realtime is served by Supabase in this environment.", { status: 404 });
  }

  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          // Stream already closed.
        }
      };
      send("retry: 3000\n\n");
      send("event: ready\ndata: {}\n\n");
      const unsubscribe = subscribe(slug, (event) => {
        send(`event: changed\ndata: ${JSON.stringify(event)}\n\n`);
      });
      const heartbeat = setInterval(() => send(": ping\n\n"), 15_000);
      request.signal.addEventListener("abort", () => {
        clearInterval(heartbeat);
        unsubscribe();
        try {
          controller.close();
        } catch {
          // Already closed.
        }
      });
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache, no-transform",
      Connection: "keep-alive",
      "X-Accel-Buffering": "no",
    },
  });
}
