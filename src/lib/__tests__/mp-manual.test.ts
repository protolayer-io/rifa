import { describe, expect, test, vi } from 'vitest';
import { createDb } from '../db';
import {
  connectWithAccessToken,
  InvalidAccessTokenError,
  MANUAL_EXPIRES_AT,
  normalizeAccessToken,
} from '../mp-manual';
import { getMpAccount, refreshMpAccountIfNeeded, saveMpAccount } from '../mp-oauth';

const KEY = 'clave-de-cifrado-para-tests-1234567890';
const NOW = new Date('2026-12-06T12:00:00Z');
const TOKEN = 'APP_USR-1234567890123456-120612-abcdef0123456789abcdef0123456789-241983636';

function profileFetch(status = 200, body: object = { id: 241983636, nickname: 'CLUB', email: 'club@example.com' }) {
  return vi.fn(async () => new Response(JSON.stringify(body), { status }));
}

describe('normalizeAccessToken', () => {
  test('acepta credenciales de producción y de prueba, sin espacios alrededor', () => {
    expect(normalizeAccessToken(`  ${TOKEN}\n`)).toBe(TOKEN);
    expect(normalizeAccessToken('TEST-1234567890-abc')).toBe('TEST-1234567890-abc');
  });

  test.each(['', 'hola', 'APP_USR-', 'TG-123456', 'APP_USR-abc def', 'Bearer APP_USR-123'])(
    'rechaza %j con un mensaje que dice qué copiar',
    (value) => {
      expect(() => normalizeAccessToken(value)).toThrow(/APP_USR-/);
    },
  );
});

describe('connectWithAccessToken', () => {
  test('verifica la credencial con Mercado Pago y guarda la cuenta cifrada', async () => {
    const db = createDb(':memory:');
    const fetchImpl = profileFetch();

    const profile = await connectWithAccessToken(db, TOKEN, KEY, fetchImpl, 'https://api.mp', NOW);

    expect(fetchImpl).toHaveBeenCalledWith('https://api.mp/users/me', {
      headers: { Authorization: `Bearer ${TOKEN}` },
    });
    expect(profile).toEqual({ nickname: 'CLUB', email: 'club@example.com' });
    expect(getMpAccount(db, KEY)).toMatchObject({
      source: 'manual',
      accessToken: TOKEN,
      userId: '241983636',
      nickname: 'CLUB',
      expiresAt: MANUAL_EXPIRES_AT,
    });
    const raw = db.prepare('SELECT access_token_enc FROM mp_accounts').get() as { access_token_enc: string };
    expect(raw.access_token_enc).not.toContain(TOKEN);
  });

  test('si Mercado Pago la rechaza no guarda nada', async () => {
    const db = createDb(':memory:');
    await expect(
      connectWithAccessToken(db, TOKEN, KEY, profileFetch(401, { message: 'invalid_token' })),
    ).rejects.toThrow(InvalidAccessTokenError);
    expect(getMpAccount(db, KEY)).toBeNull();
  });

  test.each([429, 500, 503])(
    'si Mercado Pago responde %i no culpa a la credencial: pide reintentar',
    async (status) => {
      const db = createDb(':memory:');
      const promise = connectWithAccessToken(db, TOKEN, KEY, profileFetch(status, { message: 'error' }));
      await expect(promise).rejects.not.toThrow(InvalidAccessTokenError);
      await expect(
        connectWithAccessToken(db, TOKEN, KEY, profileFetch(status, { message: 'error' })),
      ).rejects.toThrow(/intentá de nuevo/);
      expect(getMpAccount(db, KEY)).toBeNull();
    },
  );

  test('si Mercado Pago no responde avisa que hay que reintentar', async () => {
    const db = createDb(':memory:');
    const failing = vi.fn(async () => {
      throw new Error('ECONNRESET');
    });
    await expect(connectWithAccessToken(db, TOKEN, KEY, failing)).rejects.toThrow(/intentá de nuevo/);
  });

  test('reemplaza una cuenta conectada antes por OAuth', async () => {
    const db = createDb(':memory:');
    saveMpAccount(
      db,
      { accessToken: 'APP_USR-oauth', refreshToken: 'TG-1', userId: '1', expiresInSeconds: 1000, publicKey: null },
      null,
      KEY,
      NOW,
    );
    await connectWithAccessToken(db, TOKEN, KEY, profileFetch(), 'https://api.mp', NOW);
    expect(getMpAccount(db, KEY)).toMatchObject({ source: 'manual', accessToken: TOKEN });
  });

  test('una credencial pegada no se intenta renovar', async () => {
    const db = createDb(':memory:');
    await connectWithAccessToken(db, TOKEN, KEY, profileFetch(), 'https://api.mp', NOW);
    const fetchImpl = vi.fn();
    const app = { clientId: '1', clientSecret: 's', redirectUri: 'https://x/cb' };

    const farFuture = new Date('9999-12-01T00:00:00Z');
    expect(await refreshMpAccountIfNeeded(db, app, KEY, fetchImpl, farFuture)).toBe('not_needed');
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('saveMpAccount (OAuth)', () => {
  test('marca la cuenta como conectada por OAuth', () => {
    const db = createDb(':memory:');
    saveMpAccount(
      db,
      { accessToken: 'APP_USR-oauth', refreshToken: 'TG-1', userId: '1', expiresInSeconds: 1000, publicKey: null },
      null,
      KEY,
      NOW,
    );
    expect(getMpAccount(db, KEY)?.source).toBe('oauth');
  });
});
