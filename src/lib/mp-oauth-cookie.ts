import { timingSafeEqual } from 'node:crypto';
import { sessionCookieOptions } from './api';

export const MP_OAUTH_COOKIE = 'mp_oauth';
/** El código de autorización vale 10 minutos: la cookie, lo mismo. */
const OAUTH_COOKIE_SECONDS = 10 * 60;

export function oauthCookieOptions(request: Request) {
  return {
    ...sessionCookieOptions(request),
    path: '/api/mercadopago/oauth',
    maxAge: OAUTH_COOKIE_SECONDS,
  };
}

/** Lee `state.verifier` de la cookie y devuelve el verifier si el state coincide. */
export function verifierForState(cookieValue: string | undefined, state: string | null): string | null {
  if (!cookieValue || !state) return null;
  const dot = cookieValue.indexOf('.');
  if (dot <= 0) return null;
  const expected = Buffer.from(cookieValue.slice(0, dot));
  const provided = Buffer.from(state);
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) return null;
  return cookieValue.slice(dot + 1);
}
