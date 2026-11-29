/**
 * Best-effort in-memory fixed-window limiter for unauthenticated endpoints (auth forms).
 * Per server instance only; Supabase Auth enforces its own server-side limits as well, and
 * signed-in API routes use the durable Postgres limiter (check_rate_limit).
 */
const buckets = new Map<string, { count: number; resetAt: number }>();

export function hitRateLimit(key: string, max: number, windowMs: number, now = Date.now()): { ok: boolean; retryAfterSec: number } {
  if (buckets.size > 10_000) {
    for (const [k, b] of buckets) if (b.resetAt <= now) buckets.delete(k);
  }
  const b = buckets.get(key);
  if (!b || b.resetAt <= now) {
    buckets.set(key, { count: 1, resetAt: now + windowMs });
    return { ok: true, retryAfterSec: 0 };
  }
  b.count += 1;
  return { ok: b.count <= max, retryAfterSec: Math.ceil((b.resetAt - now) / 1000) };
}

export function resetRateLimits() {
  buckets.clear();
}
