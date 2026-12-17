/**
 * Pure sliding-window rate-limit helpers (no database imports - unit tested).
 *
 * The shared, cross-instance limiter lives in rate-limit-db.ts; this module
 * holds the window math, the client IP helper and an in-memory limiter used in
 * single-instance development and tests.
 */

type Bucket = { timestamps: number[] };
const buckets = new Map<string, Bucket>();

export type RateLimitResult = { allowed: boolean; retryAfterSeconds?: number };

export function checkRateLimit(
  key: string,
  max = 12,
  windowMs = 60_000,
  now = Date.now(),
): RateLimitResult {
  const bucket = buckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((timestamp) => now - timestamp < windowMs);

  if (bucket.timestamps.length >= max) {
    const oldest = bucket.timestamps[0];
    buckets.set(key, bucket);
    return { allowed: false, retryAfterSeconds: Math.ceil((windowMs - (now - oldest)) / 1000) };
  }
  bucket.timestamps.push(now);
  buckets.set(key, bucket);
  return { allowed: true };
}

/** Best-effort client IP from proxy headers. */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "unknown";
}

/** Test helper. */
export function resetRateLimits(): void {
  buckets.clear();
}
