/**
 * Best-effort, in-memory attempt limiter for PIN guesses. On serverless it is
 * per instance, which is still enough to make brute-forcing a 4-digit PIN
 * from the lunch area tedious. Production would back this with Redis.
 */
const WINDOW_MS = 5 * 60 * 1000;
const MAX_ATTEMPTS = 5;

type Bucket = { count: number; resetAt: number };
const store = ((globalThis as { __pinAttempts?: Map<string, Bucket> }).__pinAttempts ??= new Map());

export function checkAttempt(key: string): { allowed: boolean; retryAfterSeconds: number } {
  const now = Date.now();
  const bucket = store.get(key);
  if (!bucket || bucket.resetAt < now) return { allowed: true, retryAfterSeconds: 0 };
  if (bucket.count >= MAX_ATTEMPTS) {
    return { allowed: false, retryAfterSeconds: Math.ceil((bucket.resetAt - now) / 1000) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

export function recordFailure(key: string) {
  const now = Date.now();
  const bucket = store.get(key);
  if (!bucket || bucket.resetAt < now) store.set(key, { count: 1, resetAt: now + WINDOW_MS });
  else bucket.count += 1;
}

export function resetAttempts(key: string) {
  store.delete(key);
}
