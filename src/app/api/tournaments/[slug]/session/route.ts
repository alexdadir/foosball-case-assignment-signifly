import { connection } from "next/server";
import { UnlockSchema } from "@/contracts";
import { endAdminSession, startAdminSession } from "@/server/auth/admin-session";
import { checkAttempt, recordFailure, resetAttempts } from "@/server/auth/rate-limit";
import { sessionInfo } from "@/server/auth/session";
import { claimedTeams } from "@/server/auth/team-claims";
import { container } from "@/server/container";
import { AppError } from "@/server/errors";
import { clientKey, handle, json, parseBody } from "@/server/http";

type Context = RouteContext<"/api/tournaments/[slug]/session">;

export async function GET(_request: Request, { params }: Context) {
  await connection();
  return handle(async () => {
    const { slug } = await params;
    return json(await sessionInfo(slug));
  });
}

export async function POST(request: Request, { params }: Context) {
  return handle(async () => {
    const { slug } = await params;
    const key = clientKey(request, slug);
    const attempt = checkAttempt(key);
    if (!attempt.allowed) {
      throw new AppError(
        "rate_limited",
        `Too many wrong PINs. Try again in ${Math.ceil(attempt.retryAfterSeconds / 60)} min.`,
      );
    }
    const { pin } = await parseBody(request, UnlockSchema);
    if (!(await container().service.checkPin(slug, pin))) {
      recordFailure(key);
      throw new AppError("unauthorized", "That PIN doesn't match this tournament.");
    }
    resetAttempts(key);
    await startAdminSession(slug);
    return json({ isAdmin: true, teamIds: await claimedTeams(slug) });
  });
}

export async function DELETE(_request: Request, { params }: Context) {
  return handle(async () => {
    const { slug } = await params;
    await endAdminSession(slug);
    return json({ isAdmin: false, teamIds: await claimedTeams(slug) });
  });
}
