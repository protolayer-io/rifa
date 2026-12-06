/** Rate limit liviano en memoria (ventana deslizante por clave/IP). */

interface Bucket {
  timestamps: number[];
  windowMs: number;
}

const DEFAULT_WINDOW_MS = 60_000;
const DEFAULT_MAX_REQUESTS = 10;
/** Cada cuánto se barren las claves vencidas (evita que el mapa crezca sin fin). */
const SWEEP_INTERVAL_MS = 60_000;

declare global {
  // En globalThis: el build de Next tiene una copia de este módulo por ruta,
  // y el límite (por ejemplo, los intentos fallidos de login) tiene que ser
  // uno solo para todo el proceso.
  var __rifaRateLimit: { buckets: Map<string, Bucket>; lastSweep: number } | undefined;
}

globalThis.__rifaRateLimit ??= { buckets: new Map(), lastSweep: Number.NEGATIVE_INFINITY };
const state = globalThis.__rifaRateLimit;
const buckets = state.buckets;

function sweep(now: number): void {
  for (const [key, bucket] of buckets) {
    const newest = bucket.timestamps.at(-1) ?? Number.NEGATIVE_INFINITY;
    if (now - newest >= bucket.windowMs) buckets.delete(key);
  }
  state.lastSweep = now;
}

export function isRateLimited(
  key: string,
  maxRequests: number = DEFAULT_MAX_REQUESTS,
  windowMs: number = DEFAULT_WINDOW_MS,
  now: number = Date.now(),
): boolean {
  if (now - state.lastSweep >= SWEEP_INTERVAL_MS) sweep(now);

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
  state.lastSweep = Number.NEGATIVE_INFINITY;
}

/** Solo para tests: cantidad de claves en memoria. */
export function bucketCount(): number {
  return buckets.size;
}
