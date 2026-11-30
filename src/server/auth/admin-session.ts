import "server-only";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { seal, signedCookieOptions, unseal } from "./signing";

/**
 * After a correct PIN, the browser gets a signed, httpOnly cookie scoped to
 * one tournament. Not a user system — the digital version of "the
 * scorekeeper holds the pen".
 */
const MAX_AGE_SECONDS = 60 * 60 * 12;

const cookieName = (slug: string) => `fb_admin_${slug}`;

export async function startAdminSession(slug: string) {
  const expires = Math.floor(Date.now() / 1000) + MAX_AGE_SECONDS;
  (await cookies()).set(cookieName(slug), seal(`${slug}.${expires}`), {
    ...signedCookieOptions,
    maxAge: MAX_AGE_SECONDS,
  });
}

export async function endAdminSession(slug: string) {
  (await cookies()).delete(cookieName(slug));
}

export async function isAdmin(slug: string): Promise<boolean> {
  await connection(); // expiry check uses the current time — always evaluate per request
  const payload = unseal((await cookies()).get(cookieName(slug))?.value);
  if (!payload) return false;
  const [tokenSlug, expires] = payload.split(".");
  return tokenSlug === slug && Number(expires) * 1000 >= Date.now();
}
