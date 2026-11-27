import type { ApiErrorCode } from "@/contracts";

const BRAND = Symbol.for("foosball.AppError");

/** Errors the use-cases raise on purpose. Route handlers map them to HTTP. */
export class AppError extends Error {
  readonly [BRAND] = true;

  constructor(
    readonly code: ApiErrorCode,
    message: string,
    readonly details?: unknown,
  ) {
    super(message);
    this.name = "AppError";
  }
}

/**
 * Brand check instead of `instanceof`: route handlers are bundled separately,
 * so the error class can exist more than once while the service (cached on
 * globalThis) is shared between them.
 */
export function isAppError(error: unknown): error is AppError {
  return typeof error === "object" && error !== null && (error as Record<symbol, unknown>)[BRAND] === true;
}

export const httpStatus: Record<ApiErrorCode, number> = {
  validation: 422,
  not_found: 404,
  unauthorized: 401,
  conflict: 409,
  locked: 423,
  rate_limited: 429,
  internal: 500,
};
