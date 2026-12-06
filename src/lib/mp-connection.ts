import { getConfig } from './config';
import { getDb } from './db';
import { getMpAccount, hasMpAccount, type MpAccount, type MpOAuthApp } from './mp-oauth';
import type { MpStatus } from './mp-status';

export const OAUTH_CALLBACK_PATH = '/api/mercadopago/oauth/callback';

/** La aplicación OAuth del dueño, o null si faltan variables. */
export function getMpOAuthApp(): MpOAuthApp | null {
  const { mpClientId, mpClientSecret, appBaseUrl, encryptionKey, mpApiBaseUrl } = getConfig();
  if (!mpClientId || !mpClientSecret || !appBaseUrl || !encryptionKey) return null;
  return {
    clientId: mpClientId,
    clientSecret: mpClientSecret,
    redirectUri: `${appBaseUrl}${OAUTH_CALLBACK_PATH}`,
    apiBaseUrl: mpApiBaseUrl,
  };
}

/** Variables que le faltan al dueño para el botón "Conectar". */
export function missingOAuthVariables(): string[] {
  const config = getConfig();
  return [
    ['MP_CLIENT_ID', config.mpClientId],
    ['MP_CLIENT_SECRET', config.mpClientSecret],
    ['APP_BASE_URL', config.appBaseUrl],
    ['ENCRYPTION_KEY', config.encryptionKey],
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name as string);
}

/** Cuenta conectada por OAuth (con los tokens descifrados), o null. */
export function getConnectedMpAccount(): MpAccount | null {
  const { encryptionKey } = getConfig();
  if (!encryptionKey) return null;
  return getMpAccount(getDb(), encryptionKey);
}

/**
 * Token con el que se cobra: el de la cuenta conectada por el organizador o,
 * en deploys anteriores al asistente, MP_ACCESS_TOKEN.
 */
export function getActiveAccessToken(): string | null {
  return getConnectedMpAccount()?.accessToken ?? getConfig().mpAccessToken ?? null;
}

export function isMercadoPagoReady(): boolean {
  return hasMpAccount(getDb()) || Boolean(getConfig().mpAccessToken);
}

/** Estado para mostrar en el asistente y el panel (sin tokens). */
export function getMpStatus(): MpStatus {
  const account = getConnectedMpAccount();
  if (account) {
    return {
      kind: 'connected',
      nickname: account.nickname,
      email: account.email,
      expiresAt: account.expiresAt,
      refreshError: account.refreshError,
    };
  }
  if (getConfig().mpAccessToken) return { kind: 'owner_token' };
  return { kind: 'not_connected', missingVariables: missingOAuthVariables() };
}
