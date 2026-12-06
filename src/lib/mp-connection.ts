import { getConfig } from './config';
import { getDb } from './db';
import { resolveEncryptionKey } from './encryption-key';
import { getMpAccount, type MpAccount, type MpOAuthApp } from './mp-oauth';
import type { MpStatus } from './mp-status';

export const OAUTH_CALLBACK_PATH = '/api/mercadopago/oauth/callback';

/** La aplicación OAuth del dueño, o null si faltan variables. */
export function getMpOAuthApp(): MpOAuthApp | null {
  const { mpClientId, mpClientSecret, appBaseUrl, mpApiBaseUrl } = getConfig();
  if (!mpClientId || !mpClientSecret || !appBaseUrl) return null;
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
  ]
    .filter(([, value]) => !value)
    .map(([name]) => name as string);
}

/** Clave para cifrar los tokens: ENCRYPTION_KEY o una generada junto a la base. */
export function getEncryptionKey(): string {
  const { encryptionKey, databasePath } = getConfig();
  return resolveEncryptionKey(encryptionKey, databasePath);
}

/**
 * Cuenta conectada (con los tokens descifrados), o null. Si no se pueden
 * descifrar (por ejemplo, se restauró una copia sin su clave), se trata como
 * no conectada: el organizador vuelve a conectar.
 */
export function getConnectedMpAccount(): MpAccount | null {
  try {
    return getMpAccount(getDb(), getEncryptionKey());
  } catch (error) {
    console.error('No se pudieron leer las credenciales de Mercado Pago: hay que volver a conectar.', error);
    return null;
  }
}

/**
 * Token con el que se cobra: el de la cuenta conectada por el organizador o,
 * en deploys anteriores al asistente, MP_ACCESS_TOKEN.
 */
export function getActiveAccessToken(): string | null {
  return getConnectedMpAccount()?.accessToken ?? getConfig().mpAccessToken ?? null;
}

export function isMercadoPagoReady(): boolean {
  return getActiveAccessToken() !== null;
}

/** Estado para mostrar en el asistente y el panel (sin tokens). */
export function getMpStatus(): MpStatus {
  const oauthAvailable = getMpOAuthApp() !== null;
  const account = getConnectedMpAccount();
  if (account) {
    return {
      kind: 'connected',
      oauthAvailable,
      source: account.source,
      nickname: account.nickname,
      email: account.email,
      expiresAt: account.expiresAt,
      refreshError: account.refreshError,
    };
  }
  if (getConfig().mpAccessToken) return { kind: 'owner_token', oauthAvailable };
  return { kind: 'not_connected', oauthAvailable, missingVariables: missingOAuthVariables() };
}
