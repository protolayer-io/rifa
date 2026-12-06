import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getClientIp } from './client-ip';
import { getConfig } from './config';
import { isOverLimit, isRateLimited } from './rate-limit';

const MAX_FAILED_ADMIN_ATTEMPTS = 10;
const FAILED_ADMIN_WINDOW_MS = 15 * 60_000;
/** Por debajo de esto se avisa en los logs que la clave es débil. */
const RECOMMENDED_ADMIN_KEY_LENGTH = 24;

let warnedWeakKey = false;

/** Sobre estándar de respuesta: { ok, data, error }. */
export function ok<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json({ ok: true, data, error: null }, init);
}

export function fail(error: string, status: number): NextResponse {
  return NextResponse.json({ ok: false, data: null, error }, { status });
}

export function isAdminAuthorized(request: Request): boolean {
  const { adminKey } = getConfig();
  if (!adminKey) return false;
  const header = request.headers.get('authorization') ?? '';
  const provided = header.startsWith('Bearer ') ? header.slice(7) : '';
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(adminKey, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * Autoriza un request de admin. Devuelve null si pasa, o la respuesta de
 * error. Los intentos fallidos se limitan por IP (10 cada 15 minutos) para
 * que la clave no se pueda adivinar por fuerza bruta. Sin IP conocida, todos
 * los intentos comparten un mismo cupo: se prefiere bloquear el panel un rato
 * antes que permitir fuerza bruta.
 */
export function requireAdmin(request: Request): NextResponse | null {
  const config = getConfig();
  const ip = getClientIp(request.headers, config.trustedProxyHops) ?? 'desconocida';
  const failKey = `admin-fail:${ip}`;

  if (isOverLimit(failKey, MAX_FAILED_ADMIN_ATTEMPTS, FAILED_ADMIN_WINDOW_MS)) {
    return fail('Demasiados intentos fallidos. Esperá 15 minutos e intentá de nuevo.', 429);
  }
  if (!isAdminAuthorized(request)) {
    isRateLimited(failKey, MAX_FAILED_ADMIN_ATTEMPTS, FAILED_ADMIN_WINDOW_MS);
    return fail('No autorizado', 401);
  }
  if (!warnedWeakKey && (config.adminKey?.length ?? 0) < RECOMMENDED_ADMIN_KEY_LENGTH) {
    warnedWeakKey = true;
    console.warn(
      `ADMIN_KEY tiene menos de ${RECOMMENDED_ADMIN_KEY_LENGTH} caracteres: generá una más larga con \`openssl rand -base64 32\`.`,
    );
  }
  return null;
}
