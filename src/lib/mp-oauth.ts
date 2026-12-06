import { createHash, randomBytes } from 'node:crypto';
import type { Db } from './db';
import { decryptSecret, encryptSecret } from './secret-box';
import { setPublished } from './settings';

/**
 * OAuth de Mercado Pago: el organizador conecta su propia cuenta y los cobros
 * entran directo a ella. Referencia:
 * https://www.mercadopago.com.ar/developers/en/docs/security/oauth
 */
const AUTHORIZATION_URL = 'https://auth.mercadopago.com/authorization';
export const MP_API_BASE_URL = 'https://api.mercadopago.com';
const DAY_MS = 86_400_000;
/** Se renueva el token cuando le faltan menos de estos días (dura 180). */
export const REFRESH_BEFORE_DAYS = 30;

export type FetchImpl = (url: string, init?: RequestInit) => Promise<Response>;

/** La aplicación de Mercado Pago del dueño del sitio. */
export interface MpOAuthApp {
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  /** Base de la API (se cambia solo en los E2E). */
  apiBaseUrl?: string;
}

export interface MpTokens {
  accessToken: string;
  refreshToken: string;
  userId: string;
  publicKey: string | null;
  expiresInSeconds: number;
}

export interface MpProfile {
  nickname: string | null;
  email: string | null;
}

/** `oauth`: botón "Conectar"; `manual`: Access Token pegado por el organizador. */
export type MpAccountSource = 'oauth' | 'manual';

export interface MpAccount {
  source: MpAccountSource;
  accessToken: string;
  refreshToken: string;
  userId: string;
  nickname: string | null;
  email: string | null;
  publicKey: string | null;
  expiresAt: string;
  connectedAt: string;
  refreshedAt: string | null;
  refreshError: string | null;
}

export class MpOAuthError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MpOAuthError';
  }
}

export function createPkce(): { verifier: string; challenge: string } {
  const verifier = randomBytes(48).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  return { verifier, challenge };
}

export function buildAuthorizationUrl(
  app: MpOAuthApp,
  { state, challenge }: { state: string; challenge: string },
): string {
  const params = new URLSearchParams({
    client_id: app.clientId,
    response_type: 'code',
    platform_id: 'mp',
    state,
    redirect_uri: app.redirectUri,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  return `${AUTHORIZATION_URL}?${params}`;
}

interface TokenResponse {
  access_token?: string;
  refresh_token?: string;
  user_id?: number | string;
  public_key?: string;
  expires_in?: number;
  error?: string;
  message?: string;
}

async function requestToken(
  app: MpOAuthApp,
  body: Record<string, string>,
  fetchImpl: FetchImpl,
): Promise<MpTokens> {
  const res = await fetchImpl(`${app.apiBaseUrl ?? MP_API_BASE_URL}/oauth/token`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as TokenResponse;
  if (!res.ok || !json.access_token || !json.refresh_token || !json.user_id) {
    // Solo el código de error de MP: nunca el body enviado (tiene el secreto).
    throw new MpOAuthError(
      `Mercado Pago rechazó el pedido de token (${res.status} ${json.error ?? 'sin código'})`,
    );
  }
  return {
    accessToken: json.access_token,
    refreshToken: json.refresh_token,
    userId: String(json.user_id),
    publicKey: json.public_key ?? null,
    expiresInSeconds: json.expires_in ?? 180 * 86_400,
  };
}

/** Intercambia el código (vale 10 minutos, un solo uso) por los tokens. */
export function exchangeAuthorizationCode(
  app: MpOAuthApp,
  code: string,
  verifier: string,
  fetchImpl: FetchImpl = fetch,
): Promise<MpTokens> {
  return requestToken(
    app,
    {
      client_id: app.clientId,
      client_secret: app.clientSecret,
      grant_type: 'authorization_code',
      code,
      redirect_uri: app.redirectUri,
      code_verifier: verifier,
    },
    fetchImpl,
  );
}

/** Nickname y email de la cuenta (para mostrar cuál quedó conectada). */
export async function fetchMpProfile(
  accessToken: string,
  fetchImpl: FetchImpl = fetch,
  apiBaseUrl: string = MP_API_BASE_URL,
): Promise<MpProfile | null> {
  const res = await fetchImpl(`${apiBaseUrl}/users/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) return null;
  const json = (await res.json().catch(() => ({}))) as { nickname?: string; email?: string };
  return { nickname: json.nickname ?? null, email: json.email ?? null };
}

export function saveMpAccount(
  db: Db,
  tokens: MpTokens,
  profile: MpProfile | null,
  encryptionKey: string,
  now: Date = new Date(),
): void {
  const expiresAt = new Date(now.getTime() + tokens.expiresInSeconds * 1000).toISOString();
  db.prepare(
    `INSERT INTO mp_accounts (id, user_id, nickname, email, public_key, access_token_enc,
       refresh_token_enc, expires_at, connected_at, refreshed_at, refresh_error, source)
     VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 'oauth')
     ON CONFLICT (id) DO UPDATE SET
       source = excluded.source, user_id = excluded.user_id, nickname = excluded.nickname, email = excluded.email,
       public_key = excluded.public_key, access_token_enc = excluded.access_token_enc,
       refresh_token_enc = excluded.refresh_token_enc, expires_at = excluded.expires_at,
       connected_at = excluded.connected_at, refreshed_at = NULL, refresh_error = NULL`,
  ).run(
    tokens.userId,
    profile?.nickname ?? null,
    profile?.email ?? null,
    tokens.publicKey,
    encryptSecret(tokens.accessToken, encryptionKey),
    encryptSecret(tokens.refreshToken, encryptionKey),
    expiresAt,
    now.toISOString(),
  );
}

interface AccountRow {
  source: MpAccountSource;
  user_id: string;
  nickname: string | null;
  email: string | null;
  public_key: string | null;
  access_token_enc: string;
  refresh_token_enc: string;
  expires_at: string;
  connected_at: string;
  refreshed_at: string | null;
  refresh_error: string | null;
}

export function getMpAccount(db: Db, encryptionKey: string): MpAccount | null {
  const row = db.prepare('SELECT * FROM mp_accounts WHERE id = 1').get() as AccountRow | undefined;
  if (!row) return null;
  return {
    source: row.source,
    accessToken: decryptSecret(row.access_token_enc, encryptionKey),
    refreshToken: row.refresh_token_enc ? decryptSecret(row.refresh_token_enc, encryptionKey) : '',
    userId: row.user_id,
    nickname: row.nickname,
    email: row.email,
    publicKey: row.public_key,
    expiresAt: row.expires_at,
    connectedAt: row.connected_at,
    refreshedAt: row.refreshed_at,
    refreshError: row.refresh_error,
  };
}

export function hasMpAccount(db: Db): boolean {
  return Boolean(db.prepare('SELECT 1 FROM mp_accounts WHERE id = 1').get());
}

/** Borra los tokens y despublica la rifa (sin cuenta no se puede cobrar). */
export function disconnectMpAccount(db: Db): void {
  db.transaction(() => {
    db.prepare('DELETE FROM mp_accounts WHERE id = 1').run();
    setPublished(db, false);
  })();
}

export function isTokenExpired(account: Pick<MpAccount, 'expiresAt'>, now: Date = new Date()): boolean {
  return account.expiresAt <= now.toISOString();
}

export type RefreshResult = 'no_account' | 'not_needed' | 'refreshed' | 'failed';

/**
 * Renueva el token si le faltan menos de 30 días. Mercado Pago entrega un
 * refresh token nuevo en cada renovación: hay que guardar el nuevo. Si
 * falla, queda el error para que el panel pida volver a conectar.
 */
export async function refreshMpAccountIfNeeded(
  db: Db,
  app: MpOAuthApp,
  encryptionKey: string,
  fetchImpl: FetchImpl = fetch,
  now: Date = new Date(),
): Promise<RefreshResult> {
  const account = getMpAccount(db, encryptionKey);
  if (!account) return 'no_account';
  // Las credenciales pegadas a mano no vencen ni tienen refresh token.
  if (account.source === 'manual') return 'not_needed';
  const remainingMs = new Date(account.expiresAt).getTime() - now.getTime();
  if (remainingMs > REFRESH_BEFORE_DAYS * DAY_MS) return 'not_needed';

  try {
    const tokens = await requestToken(
      app,
      {
        client_id: app.clientId,
        client_secret: app.clientSecret,
        grant_type: 'refresh_token',
        refresh_token: account.refreshToken,
      },
      fetchImpl,
    );
    const expiresAt = new Date(now.getTime() + tokens.expiresInSeconds * 1000).toISOString();
    db.prepare(
      `UPDATE mp_accounts SET access_token_enc = ?, refresh_token_enc = ?, expires_at = ?,
         public_key = COALESCE(?, public_key), refreshed_at = ?, refresh_error = NULL WHERE id = 1`,
    ).run(
      encryptSecret(tokens.accessToken, encryptionKey),
      encryptSecret(tokens.refreshToken, encryptionKey),
      expiresAt,
      tokens.publicKey,
      now.toISOString(),
    );
    return 'refreshed';
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    db.prepare('UPDATE mp_accounts SET refresh_error = ? WHERE id = 1').run(message);
    return 'failed';
  }
}
