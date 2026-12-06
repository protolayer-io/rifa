import type { Db } from './db';
import { MP_API_BASE_URL, type FetchImpl, type MpProfile } from './mp-oauth';
import { encryptSecret } from './secret-box';

/**
 * Conexión con credenciales propias: el organizador pega el Access Token de
 * su aplicación de Mercado Pago. Sirve aunque el dueño del sitio no haya
 * creado la aplicación OAuth. Estas credenciales no vencen.
 */
export const MANUAL_EXPIRES_AT = '9999-12-31T23:59:59.000Z';

const TOKEN_PATTERN = /^(APP_USR|TEST)-[A-Za-z0-9_-]{6,}$/;
const FORMAT_MESSAGE =
  'Eso no parece un Access Token. Copiá el que empieza con APP_USR- (en "Credenciales de producción").';

export class InvalidAccessTokenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'InvalidAccessTokenError';
  }
}

export function normalizeAccessToken(value: string): string {
  const token = value.trim();
  if (!TOKEN_PATTERN.test(token)) throw new InvalidAccessTokenError(FORMAT_MESSAGE);
  return token;
}

interface ProfileJson {
  id?: number | string;
  nickname?: string;
  email?: string;
}

const RETRY_MESSAGE = 'No pudimos comunicarnos con Mercado Pago. Esperá un momento e intentá de nuevo.';

/** Demasiados pedidos o Mercado Pago con problemas: el token puede estar bien. */
function isTemporaryFailure(status: number): boolean {
  return status === 429 || status >= 500;
}

async function fetchOwnProfile(token: string, fetchImpl: FetchImpl, apiBase: string): Promise<ProfileJson> {
  let res: Response;
  try {
    res = await fetchImpl(`${apiBase}/users/me`, { headers: { Authorization: `Bearer ${token}` } });
  } catch {
    throw new Error(RETRY_MESSAGE);
  }
  if (isTemporaryFailure(res.status)) throw new Error(RETRY_MESSAGE);
  const json = (await res.json().catch(() => ({}))) as ProfileJson;
  if (!res.ok || !json.id) {
    throw new InvalidAccessTokenError(
      'Mercado Pago no aceptó esa credencial. Revisá que sea el Access Token de producción y que lo hayas copiado completo.',
    );
  }
  return json;
}

/** Verifica el token con Mercado Pago y lo guarda cifrado (reemplaza la cuenta anterior). */
export async function connectWithAccessToken(
  db: Db,
  rawToken: string,
  encryptionKey: string,
  fetchImpl: FetchImpl = fetch,
  apiBase: string = MP_API_BASE_URL,
  now: Date = new Date(),
): Promise<MpProfile> {
  const token = normalizeAccessToken(rawToken);
  const json = await fetchOwnProfile(token, fetchImpl, apiBase);
  const profile = { nickname: json.nickname ?? null, email: json.email ?? null };
  db.prepare(
    `INSERT INTO mp_accounts (id, source, user_id, nickname, email, public_key, access_token_enc,
       refresh_token_enc, expires_at, connected_at, refreshed_at, refresh_error)
     VALUES (1, 'manual', ?, ?, ?, NULL, ?, ?, ?, ?, NULL, NULL)
     ON CONFLICT (id) DO UPDATE SET
       source = 'manual', user_id = excluded.user_id, nickname = excluded.nickname,
       email = excluded.email, public_key = NULL, access_token_enc = excluded.access_token_enc,
       refresh_token_enc = excluded.refresh_token_enc, expires_at = excluded.expires_at,
       connected_at = excluded.connected_at, refreshed_at = NULL, refresh_error = NULL`,
  ).run(
    String(json.id),
    profile.nickname,
    profile.email,
    encryptSecret(token, encryptionKey),
    '', // sin refresh token
    MANUAL_EXPIRES_AT,
    now.toISOString(),
  );
  return profile;
}
