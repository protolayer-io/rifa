/** Rate limit liviano en memoria (ventana deslizante por clave/IP). */

interface Bucket {
  timestamps: number[];
  windowMs: number;
}

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_MAX_REQUESTS = 10;
/** Cada cuánto se barren las claves vencidas (evita que el mapa crezca sin fin). */
const SWEEP_INTERVAL_MS = 60_000;

const buckets = new Map<string, Bucket>();
let lastSweep = Number.NEGATIVE_INFINITY;

function sweep(now: number): void {
  for (const [key, bucket] of buckets) {
    const newest = bucket.timestamps.at(-1) ?? Number.NEGATIVE_INFINITY;
    if (now - newest >= bucket.windowMs) buckets.delete(key);
  }
  lastSweep = now;
}

export function isRateLimited(
  key: string,
  maxRequests: number = DEFAULT_MAX_REQUESTS,
  windowMs: number = DEFAULT_WINDOW_MS,
  now: number = Date.now(),
): boolean {
  if (now - lastSweep >= SWEEP_INTERVAL_MS) sweep(now);

  const previous = buckets.get(key)?.timestamps ?? [];
  const timestamps = previous.filter((t) => now - t < windowMs);
  if (timestamps.length >= maxRequests) {
    buckets.set(key, { timestamps, windowMs });
    return true;
  }
  buckets.set(key, { timestamps: [...timestamps, now], windowMs });
  return false;
}

/** Indica si la clave ya alcanzó el máximo, sin registrar un intento nuevo. */
export function isOverLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  now: number = Date.now(),
): boolean {
  const timestamps = buckets.get(key)?.timestamps ?? [];
  return timestamps.filter((t) => now - t < windowMs).length >= maxRequests;
}

/** Solo para tests. */
export function resetRateLimits(): void {
  buckets.clear();
  lastSweep = Number.NEGATIVE_INFINITY;
}

/** Solo para tests: cantidad de claves en memoria. */
export function bucketCount(): number {
  return buckets.size;
}
