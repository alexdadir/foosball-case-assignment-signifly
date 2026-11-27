import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { connection } from "next/server";

/**
 * After a correct PIN, the browser gets a signed, httpOnly cookie scoped to
 * one tournament. Not a user system — the digital version of "the
 * scorekeeper holds the pen".
 */
const MAX_AGE_SECONDS = 60 * 60 * 12;
const DEV_SECRET = "dev-only-secret-change-me";

function secret() {
  const value = process.env.SESSION_SECRET;
  if (!value && process.env.NODE_ENV === "production") {
    console.warn("[auth] SESSION_SECRET is not set — using an insecure development secret.");
  }
  return value ?? DEV_SECRET;
}

const cookieName = (slug: string) => `fb_admin_${slug}`;

function sign(payload: string) {
  return createHmac("sha256", secret()).update(payload).digest("base64url");
}

export async function startAdminSession(slug: string) {
  const expires = Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS;
  const payload = `${slug}.${expires}`;
  (await cookies()).set(cookieName(slug), `${payload}.${sign(payload)}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function endAdminSession(slug: string) {
  (await cookies()).delete(cookieName(slug));
}

export async function isAdmin(slug: string): Promise<boolean> {
  await connection(); // expiry check uses the current time — always evaluate per request
  const token = (await cookies()).get(cookieName(slug))?.value;
  if (!token) return false;
  const lastDot = token.lastIndexOf(".");
  const payload = token.slice(0, lastDot);
  const signature = token.slice(lastDot + 1);
  const [tokenSlug, expires] = payload.split(".");
  if (tokenSlug !== slug || Number(expires) * 1000 < Date.now()) return false;
  const expected = Buffer.from(sign(payload));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
