import "server-only";
import type { z } from "zod";
import type { ApiErrorBody } from "@/contracts";
import { isAdmin } from "./auth/admin-session";
import { describeDevice } from "./device";
import { AppError, httpStatus, isAppError } from "./errors";
import type { RequestContext } from "./tournament-service";

const noStore = { "Cache-Control": "no-store" };

export function json<T>(data: T, init: ResponseInit = {}) {
  return Response.json(data, { ...init, headers: { ...noStore, ...init.headers } });
}

/** Wraps a route handler so every failure leaves as a typed `ApiErrorBody`. */
export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (error) {
    if (isAppError(error)) {
      const body: ApiErrorBody = { error: { code: error.code, message: error.message, details: error.details } };
      return json(body, { status: httpStatus[error.code] });
    }
    console.error("[api] unexpected error", error);
    const body: ApiErrorBody = { error: { code: "internal", message: "Something went wrong. Please try again." } };
    return json(body, { status: 500 });
  }
}

export async function parseBody<S extends z.ZodType>(request: Request, schema: S): Promise<z.infer<S>> {
  const raw = await request.json().catch(() => {
    throw new AppError("validation", "Request body must be JSON.");
  });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    throw new AppError("validation", parsed.error.issues[0]?.message ?? "Invalid request.", parsed.error.issues);
  }
  return parsed.data;
}

/** Like `parseBody`, but an empty body counts as `{}` (e.g. a DELETE without one). */
export async function parseOptionalBody<S extends z.ZodType>(request: Request, schema: S): Promise<z.infer<S>> {
  const text = await request.text();
  return parseBody(new Request(request.url, { method: "POST", body: text.trim() ? text : "{}" }), schema);
}

export async function requireAdmin(slug: string) {
  if (!(await isAdmin(slug))) {
    throw new AppError("unauthorized", "Unlock scorekeeper mode with the tournament PIN first.");
  }
}

export function requestContext(request: Request): RequestContext {
  return { device: describeDevice(request.headers.get("user-agent")) };
}

export function clientKey(request: Request, slug: string) {
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  return `${slug}:${ip}`;
}
