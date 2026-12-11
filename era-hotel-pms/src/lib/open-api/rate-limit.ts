const buckets = new Map<string, number[]>();

export function resetOpenApiRateLimitForTests(): void {
  buckets.clear();
}

/** Sliding window. Returns retryAfterSec when the bucket is full. */
export function takeOpenApiRateLimit(
  bucket: string,
  limit: number,
  now = Date.now(),
  windowMs = 60_000,
): { ok: true } | { ok: false; retryAfterSec: number } {
  const prior = buckets.get(bucket) ?? [];
  const inWindow = prior.filter((stamp) => now - stamp < windowMs);
  if (inWindow.length >= limit) {
    const oldest = inWindow[0] ?? now;
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    buckets.set(bucket, inWindow);
    return { ok: false, retryAfterSec };
  }
  inWindow.push(now);
  buckets.set(bucket, inWindow);
  return { ok: true };
}
