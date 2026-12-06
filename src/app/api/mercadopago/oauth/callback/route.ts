import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { getMpOAuthApp } from '@/lib/mp-connection';
import { exchangeAuthorizationCode, fetchMpProfile, saveMpAccount } from '@/lib/mp-oauth';
import { MP_OAUTH_COOKIE, oauthCookieOptions, verifierForState } from '@/lib/mp-oauth-cookie';
import { getCurrentSetupProgress } from '@/lib/setup-server';

export const dynamic = 'force-dynamic';

type Outcome = 'conectado' | 'cancelado' | 'error';

function back(request: NextRequest, outcome: Outcome): NextResponse {
  const path = getCurrentSetupProgress().isComplete ? '/admin' : '/configurar';
  const base = getConfig().appBaseUrl ?? request.nextUrl.origin;
  const response = NextResponse.redirect(`${base}${path}?mp=${outcome}`);
  response.cookies.set(MP_OAUTH_COOKIE, '', { ...oauthCookieOptions(request), maxAge: 0 });
  return response;
}

/** Vuelta de Mercado Pago: valida el state, intercambia el código y guarda la cuenta. */
export async function GET(request: NextRequest) {
  if (requireAdmin(request)) {
    return NextResponse.redirect(new URL('/admin/login', request.nextUrl.origin));
  }
  const params = request.nextUrl.searchParams;
  const verifier = verifierForState(request.cookies.get(MP_OAUTH_COOKIE)?.value, params.get('state'));
  if (!verifier) return back(request, 'error');
  if (params.get('error')) return back(request, 'cancelado');
  const code = params.get('code');
  const app = getMpOAuthApp();
  const { encryptionKey } = getConfig();
  if (!code || !app || !encryptionKey) return back(request, 'error');

  try {
    const tokens = await exchangeAuthorizationCode(app, code, verifier);
    const profile = await fetchMpProfile(tokens.accessToken, fetch, app.apiBaseUrl).catch(
      () => null,
    );
    saveMpAccount(getDb(), tokens, profile, encryptionKey);
  } catch (error) {
    // El mensaje solo trae el código de error de MP, nunca tokens ni secretos.
    console.error('OAuth Mercado Pago:', error instanceof Error ? error.message : error);
    return back(request, 'error');
  }
  return back(request, 'conectado');
}
