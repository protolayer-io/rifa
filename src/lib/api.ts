import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getSession, SESSION_COOKIE, SESSION_DAYS, sessionTokenFromCookieHeader } from './auth';
import { getClientIp } from './client-ip';
import { getConfig } from './config';
import { getDb } from './db';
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

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function adminFailKey(request: Request): string {
  const ip = getClientIp(request.headers, getConfig().trustedProxyHops) ?? 'desconocida';
  return `admin-fail:${ip}`;
}

/** Límite de intentos fallidos (clave, contraseña o sesión) por IP. */
export function isAdminLocked(request: Request): boolean {
  return isOverLimit(adminFailKey(request), MAX_FAILED_ADMIN_ATTEMPTS, FAILED_ADMIN_WINDOW_MS);
}

export function recordAdminFailure(request: Request): void {
  isRateLimited(adminFailKey(request), MAX_FAILED_ADMIN_ATTEMPTS, FAILED_ADMIN_WINDOW_MS);
}

export const LOCKED_MESSAGE = 'Demasiados intentos fallidos. Esperá 15 minutos e intentá de nuevo.';

/**
 * Protección CSRF: el header `Origin` tiene que ser el del propio sitio
 * (APP_BASE_URL o el host del request). Los navegadores lo mandan en todo
 * POST; un request sin Origin se rechaza.
 */
export function isSameOrigin(request: Request): boolean {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  const allowed = new Set<string>([new URL(request.url).origin]);
  const { appBaseUrl } = getConfig();
  if (appBaseUrl) allowed.add(new URL(appBaseUrl).origin);
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host');
  if (host) {
    allowed.add(`https://${host}`);
    allowed.add(`http://${host}`);
  }
  return allowed.has(origin);
}

function isHttps(request: Request): boolean {
  const { appBaseUrl } = getConfig();
  return (
    appBaseUrl?.startsWith('https://') === true ||
    request.url.startsWith('https://') ||
    request.headers.get('x-forwarded-proto') === 'https'
  );
}

/** Opciones de la cookie de sesión: httpOnly, SameSite=Lax, 7 días. */
export function sessionCookieOptions(request: Request) {
  return {
    httpOnly: true,
    secure: isHttps(request),
    sameSite: 'lax' as const,
    path: '/',
    maxAge: SESSION_DAYS * 24 * 60 * 60,
  };
}

export function sessionTokenFrom(request: Request): string | null {
  return sessionTokenFromCookieHeader(request.headers.get('cookie'));
}

function hasValidSession(request: Request): boolean {
  const token = sessionTokenFrom(request);
  return Boolean(token && getSession(getDb(), token));
}

function warnIfWeakKey(): void {
  const { adminKey } = getConfig();
  if (!warnedWeakKey && (adminKey?.length ?? 0) < RECOMMENDED_ADMIN_KEY_LENGTH) {
    warnedWeakKey = true;
    console.warn(
      `ADMIN_KEY tiene menos de ${RECOMMENDED_ADMIN_KEY_LENGTH} caracteres: generá una más larga con \`openssl rand -base64 32\`.`,
    );
  }
}

/**
 * Autoriza un request de admin. Devuelve null si pasa, o la respuesta de
 * error. Acepta la cookie de sesión del panel (con chequeo de origen en los
 * POST) o `Authorization: Bearer <ADMIN_KEY>` (acceso de emergencia del
 * dueño, curl). Los intentos fallidos se limitan por IP (10 cada 15 minutos).
 * Sin IP conocida, todos los intentos comparten un mismo cupo: se prefiere
 * bloquear el panel un rato antes que permitir fuerza bruta.
 */
export function requireAdmin(request: Request): NextResponse | null {
  if (isAdminLocked(request)) return fail(LOCKED_MESSAGE, 429);
  if (isAdminAuthorized(request)) {
    warnIfWeakKey();
    return null;
  }
  if (hasValidSession(request)) {
    if (!SAFE_METHODS.has(request.method) && !isSameOrigin(request)) {
      return fail('Origen no permitido', 403);
    }
    return null;
  }
  recordAdminFailure(request);
  return fail('No autorizado', 401);
}

export { SESSION_COOKIE };
