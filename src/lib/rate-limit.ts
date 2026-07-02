/** Rate limit liviano en memoria (ventana deslizante por clave/IP). */

interface Bucket {
  timestamps: number[];
}

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_MAX_REQUESTS = 10;

const buckets = new Map<string, Bucket>();

export function isRateLimited(
  key: string,
  maxRequests: number = DEFAULT_MAX_REQUESTS,
  windowMs: number = DEFAULT_WINDOW_MS,
  now: number = Date.now(),
): boolean {
  const bucket = buckets.get(key) ?? { timestamps: [] };
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < windowMs);
  if (bucket.timestamps.length >= maxRequests) {
    buckets.set(key, bucket);
    return true;
  }
  bucket.timestamps.push(now);
  buckets.set(key, bucket);
  return false;
}

/** Solo para tests. */
export function resetRateLimits(): void {
  buckets.clear();
}
