import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * HMAC-signed cookie values: the browser can hold them but not forge or
 * alter them. Used for the scorekeeper session and for sign-up claims.
 */
const DEV_SECRET = "dev-only-secret-change-me";

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value && process.env.NODE_ENV === "production") {
    console.warn("[auth] SESSION_SECRET is not set — using an insecure development secret.");
  }
  return value ?? DEV_SECRET;
}

function sign(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

/** `payload.signature`. The payload must not contain dots after its last field. */
export function seal(payload: string) {
  return `${payload}.${sign(payload)}`;
}

/** The payload if the signature checks out, otherwise null. */
export function unseal(token: string | undefined): string | null {
  if (!token) return null;
  const lastDot = token.lastIndexOf(".");
  if (lastDot <= 0) return null;
  const payload = token.slice(0, lastDot);
  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(token.slice(lastDot + 1));
  return expected.length === actual.length && timingSafeEqual(expected, actual) ? payload : null;
}

export const signedCookieOptions = {
  httpOnly: true,
  sameSite: "lax",
  secure: process.env.NODE_ENV === "production",
  path: "/",
} as const;
