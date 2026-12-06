import { createHash } from 'node:crypto';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createDb, type Db } from '../db';
import {
  buildAuthorizationUrl,
  createPkce,
  disconnectMpAccount,
  exchangeAuthorizationCode,
  getMpAccount,
  isTokenExpired,
  MpOAuthError,
  refreshMpAccountIfNeeded,
  saveMpAccount,
  type MpOAuthApp,
} from '../mp-oauth';
import { getRaffleSettings, saveRaffleSettings, setPublished } from '../settings';

const KEY = 'clave-de-cifrado-para-tests-1234567890';
const APP: MpOAuthApp = {
  clientId: '1234',
  clientSecret: 'secreto-app',
  redirectUri: 'https://rifa.example/api/mercadopago/oauth/callback',
};
const DAY = 86_400_000;
const NOW = new Date('2026-12-06T12:00:00Z');

function tokenResponse(overrides: object = {}) {
  return {
    access_token: 'APP_USR-access-1',
    token_type: 'bearer',
    expires_in: 15_552_000,
    scope: 'offline_access read write',
    user_id: 241983636,
    refresh_token: 'TG-refresh-1',
    public_key: 'APP_USR-public-1',
    live_mode: true,
    ...overrides,
  };
}

function fakeFetch(body: object, status = 200) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

let db: Db;
beforeEach(() => {
  db = createDb(':memory:');
});

describe('authorization URL y PKCE', () => {
  test('el challenge es SHA-256 en base64url del verifier', () => {
    const { verifier, challenge } = createPkce();
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43,128}$/);
    expect(challenge).toBe(createHash('sha256').update(verifier).digest('base64url'));
  });

  test('arma la URL de autorización con state y PKCE', () => {
    const url = new URL(buildAuthorizationUrl(APP, { state: 'estado-1', challenge: 'abc' }));
    expect(url.origin + url.pathname).toBe('https://auth.mercadopago.com/authorization');
    expect(Object.fromEntries(url.searchParams)).toEqual({
      client_id: '1234',
      response_type: 'code',
      platform_id: 'mp',
      state: 'estado-1',
      redirect_uri: APP.redirectUri,
      code_challenge: 'abc',
      code_challenge_method: 'S256',
    });
  });
});

describe('exchangeAuthorizationCode', () => {
  test('intercambia el código con el verifier y devuelve los tokens', async () => {
    const fetchImpl = fakeFetch(tokenResponse());

    const tokens = await exchangeAuthorizationCode(APP, 'TG-code', 'verifier-1', fetchImpl);

    expect(tokens).toMatchObject({ accessToken: 'APP_USR-access-1', userId: '241983636' });
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.mercadopago.com/oauth/token');
    expect(JSON.parse(String(init.body))).toEqual({
      client_id: '1234',
      client_secret: 'secreto-app',
      grant_type: 'authorization_code',
      code: 'TG-code',
      redirect_uri: APP.redirectUri,
      code_verifier: 'verifier-1',
    });
  });

  test('un error de Mercado Pago se informa sin exponer secretos', async () => {
    const fetchImpl = fakeFetch({ error: 'invalid_grant', message: 'code expired' }, 400);
    const error = await exchangeAuthorizationCode(APP, 'TG-code', 'v', fetchImpl).catch((e) => e);
    expect(error).toBeInstanceOf(MpOAuthError);
    expect(error.message).toMatch(/invalid_grant/);
    expect(error.message).not.toContain('secreto-app');
  });
});

describe('cuenta conectada', () => {
  test('guarda los tokens cifrados y los recupera', async () => {
    const tokens = await exchangeAuthorizationCode(APP, 'c', 'v', fakeFetch(tokenResponse()));
    saveMpAccount(db, tokens, { nickname: 'COMEDOR', email: 'org@example.com' }, KEY, NOW);

    const raw = JSON.stringify(db.prepare('SELECT * FROM mp_accounts').all());
    expect(raw).not.toContain('APP_USR-access-1');
    expect(raw).not.toContain('TG-refresh-1');

    expect(getMpAccount(db, KEY)).toMatchObject({
      accessToken: 'APP_USR-access-1',
      refreshToken: 'TG-refresh-1',
      userId: '241983636',
      nickname: 'COMEDOR',
      expiresAt: new Date(NOW.getTime() + 180 * DAY).toISOString(),
      refreshError: null,
    });
  });

  test('sin cuenta devuelve null', () => {
    expect(getMpAccount(db, KEY)).toBeNull();
  });

  test('desconectar borra los tokens y despublica la rifa', async () => {
    saveRaffleSettings(db, { raffleName: 'Rifa', pricePerNumberArs: 1, startNumber: 1, totalNumbers: 2 });
    setPublished(db, true);
    const tokens = await exchangeAuthorizationCode(APP, 'c', 'v', fakeFetch(tokenResponse()));
    saveMpAccount(db, tokens, null, KEY, NOW);

    disconnectMpAccount(db);

    expect(getMpAccount(db, KEY)).toBeNull();
    expect(getRaffleSettings(db)?.publishedAt).toBeNull();
  });
});

describe('refreshMpAccountIfNeeded', () => {
  async function connect(expiresInDays: number) {
    const tokens = await exchangeAuthorizationCode(
      APP,
      'c',
      'v',
      fakeFetch(tokenResponse({ expires_in: expiresInDays * 86_400 })),
    );
    saveMpAccount(db, tokens, null, KEY, NOW);
  }

  test('no renueva si faltan más de 30 días', async () => {
    await connect(100);
    const fetchImpl = fakeFetch(tokenResponse());
    expect(await refreshMpAccountIfNeeded(db, APP, KEY, fetchImpl, NOW)).toBe('not_needed');
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test('renueva cuando faltan menos de 30 días y guarda el NUEVO refresh token', async () => {
    await connect(20);
    const fetchImpl = fakeFetch(
      tokenResponse({ access_token: 'APP_USR-access-2', refresh_token: 'TG-refresh-2' }),
    );

    expect(await refreshMpAccountIfNeeded(db, APP, KEY, fetchImpl, NOW)).toBe('refreshed');

    const [, init] = fetchImpl.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body))).toEqual({
      client_id: '1234',
      client_secret: 'secreto-app',
      grant_type: 'refresh_token',
      refresh_token: 'TG-refresh-1',
    });
    expect(getMpAccount(db, KEY)).toMatchObject({
      accessToken: 'APP_USR-access-2',
      refreshToken: 'TG-refresh-2',
      refreshError: null,
    });
  });

  test('si la renovación falla, deja el aviso para el panel y conserva el token', async () => {
    await connect(20);
    const result = await refreshMpAccountIfNeeded(
      db,
      APP,
      KEY,
      fakeFetch({ error: 'invalid_grant' }, 400),
      NOW,
    );
    expect(result).toBe('failed');
    expect(getMpAccount(db, KEY)).toMatchObject({
      accessToken: 'APP_USR-access-1',
      refreshError: expect.stringMatching(/invalid_grant/),
    });
  });

  test('sin cuenta conectada no hace nada', async () => {
    expect(await refreshMpAccountIfNeeded(db, APP, KEY, fakeFetch({}), NOW)).toBe('no_account');
  });
});

describe('isTokenExpired', () => {
  test('vencido → hay que volver a conectar', () => {
    expect(isTokenExpired({ expiresAt: '2026-12-01T00:00:00.000Z' }, NOW)).toBe(true);
    expect(isTokenExpired({ expiresAt: '2027-01-01T00:00:00.000Z' }, NOW)).toBe(false);
  });
});
