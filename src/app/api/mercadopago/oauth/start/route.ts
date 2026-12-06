import { randomBytes } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { fail, requireAdmin } from '@/lib/api';
import { getMpOAuthApp, missingOAuthVariables } from '@/lib/mp-connection';
import { buildAuthorizationUrl, createPkce } from '@/lib/mp-oauth';
import { MP_OAUTH_COOKIE, oauthCookieOptions } from '@/lib/mp-oauth-cookie';

export const dynamic = 'force-dynamic';

/** "Conectar con Mercado Pago": redirige a autorizar con state (anti-CSRF) y PKCE. */
export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const app = getMpOAuthApp();
  if (!app) {
    return fail(
      `El dueño del sitio tiene que configurar: ${missingOAuthVariables().join(', ')}.`,
      503,
    );
  }
  const state = randomBytes(24).toString('base64url');
  const { verifier, challenge } = createPkce();
  const response = NextResponse.redirect(buildAuthorizationUrl(app, { state, challenge }));
  response.cookies.set(MP_OAUTH_COOKIE, `${state}.${verifier}`, oauthCookieOptions(request));
  return response;
}
