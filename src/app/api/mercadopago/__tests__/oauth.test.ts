import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createAdminUser, createSession } from '@/lib/auth';
import { resetConfigCache } from '@/lib/config';
import type { Db } from '@/lib/db';
import { getMpAccount } from '@/lib/mp-oauth';
import { resetRateLimits } from '@/lib/rate-limit';
import { getRaffleSettings, saveRaffleSettings, setPublished } from '@/lib/settings';

vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>();
  const holder = { db: actual.createDb(':memory:') };
  return { ...actual, getDb: () => holder.db, __holder: holder };
});

const dbModule = (await import('@/lib/db')) as unknown as {
  createDb: (p: string) => Db;
  __holder: { db: Db };
};
const { GET: START } = await import('../oauth/start/route');
const { GET: CALLBACK } = await import('../oauth/callback/route');
const { POST: DISCONNECT } = await import('../disconnect/route');

const BASE = 'https://rifa.example';
const KEY = 'clave-de-cifrado-para-tests-1234567890';
let session: string;

function get(path: string, cookie = session): NextRequest {
  return new NextRequest(`${BASE}${path}`, { headers: { cookie } });
}

async function startFlow(): Promise<{ state: string; oauthCookie: string }> {
  const res = await START(get('/api/mercadopago/oauth/start'));
  const location = new URL(res.headers.get('location') ?? '');
  const oauthCookie = (res.headers.get('set-cookie') ?? '').split(';')[0];
  return { state: location.searchParams.get('state') ?? '', oauthCookie };
}

beforeEach(async () => {
  Object.assign(process.env, {
    MP_CLIENT_ID: '1234',
    MP_CLIENT_SECRET: 'secreto-app',
    APP_BASE_URL: BASE,
    ENCRYPTION_KEY: KEY,
  });
  resetConfigCache();
  resetRateLimits();
  dbModule.__holder.db = dbModule.createDb(':memory:');
  const user = await createAdminUser(dbModule.__holder.db, 'org@example.com', 'clave-segura-123');
  session = `rifa_session=${createSession(dbModule.__holder.db, user.id)}`;
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('GET /api/mercadopago/oauth/start', () => {
  test('redirige a Mercado Pago con state y PKCE, y guarda el verifier en una cookie', async () => {
    const res = await START(get('/api/mercadopago/oauth/start'));

    expect(res.status).toBe(307);
    const location = new URL(res.headers.get('location') ?? '');
    expect(location.origin).toBe('https://auth.mercadopago.com');
    expect(location.searchParams.get('redirect_uri')).toBe(
      `${BASE}/api/mercadopago/oauth/callback`,
    );
    expect(location.searchParams.get('code_challenge_method')).toBe('S256');
    const cookie = res.headers.get('set-cookie') ?? '';
    expect(cookie).toMatch(/^mp_oauth=/);
    expect(cookie).toMatch(/HttpOnly/i);
  });

  test('sin sesión no arranca', async () => {
    const res = await START(get('/api/mercadopago/oauth/start', ''));
    expect(res.status).toBe(401);
  });

  test('sin las variables de la aplicación avisa cuáles faltan', async () => {
    delete process.env.MP_CLIENT_SECRET;
    resetConfigCache();
    const res = await START(get('/api/mercadopago/oauth/start'));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/MP_CLIENT_SECRET/);
  });
});

describe('GET /api/mercadopago/oauth/callback', () => {
  test('con state válido intercambia el código y guarda la cuenta cifrada', async () => {
    const { state, oauthCookie } = await startFlow();
    const fetchMock = vi.fn(async (url: string) =>
      url.endsWith('/oauth/token')
        ? Response.json({
            access_token: 'APP_USR-access',
            refresh_token: 'TG-refresh',
            user_id: 99,
            public_key: 'APP_USR-public',
            expires_in: 15_552_000,
          })
        : Response.json({ nickname: 'COMEDOR', email: 'org@example.com' }),
    );
    vi.stubGlobal('fetch', fetchMock);

    const res = await CALLBACK(
      get(`/api/mercadopago/oauth/callback?code=TG-code&state=${state}`, `${session}; ${oauthCookie}`),
    );

    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe(`${BASE}/configurar?mp=conectado`);
    expect(getMpAccount(dbModule.__holder.db, KEY)).toMatchObject({
      accessToken: 'APP_USR-access',
      userId: '99',
      nickname: 'COMEDOR',
    });
  });

  test('con un state distinto rechaza y no consulta a Mercado Pago', async () => {
    const { oauthCookie } = await startFlow();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const res = await CALLBACK(
      get('/api/mercadopago/oauth/callback?code=TG-code&state=otro', `${session}; ${oauthCookie}`),
    );

    expect(res.headers.get('location')).toBe(`${BASE}/configurar?mp=error`);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(getMpAccount(dbModule.__holder.db, KEY)).toBeNull();
  });

  test('si la persona cancela en Mercado Pago vuelve al asistente con el aviso', async () => {
    const { state, oauthCookie } = await startFlow();
    const res = await CALLBACK(
      get(
        `/api/mercadopago/oauth/callback?error=access_denied&state=${state}`,
        `${session}; ${oauthCookie}`,
      ),
    );
    expect(res.headers.get('location')).toBe(`${BASE}/configurar?mp=cancelado`);
  });

  test('si Mercado Pago rechaza el código vuelve con error', async () => {
    const { state, oauthCookie } = await startFlow();
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({ error: 'invalid_grant' }, { status: 400 })));
    vi.spyOn(console, 'error').mockImplementation(() => {});

    const res = await CALLBACK(
      get(`/api/mercadopago/oauth/callback?code=viejo&state=${state}`, `${session}; ${oauthCookie}`),
    );
    expect(res.headers.get('location')).toBe(`${BASE}/configurar?mp=error`);
  });
});

describe('POST /api/mercadopago/disconnect', () => {
  test('borra la cuenta y despublica la rifa', async () => {
    const db = dbModule.__holder.db;
    saveRaffleSettings(db, { raffleName: 'Rifa', pricePerNumberArs: 1, startNumber: 1, totalNumbers: 2 });
    setPublished(db, true);
    const { saveMpAccount } = await import('@/lib/mp-oauth');
    saveMpAccount(
      db,
      { accessToken: 'a', refreshToken: 'r', userId: '1', publicKey: null, expiresInSeconds: 100 },
      null,
      KEY,
    );

    const res = await DISCONNECT(
      new NextRequest(`${BASE}/api/mercadopago/disconnect`, {
        method: 'POST',
        headers: { cookie: session, origin: BASE },
      }),
    );

    expect(res.status).toBe(200);
    expect(getMpAccount(db, KEY)).toBeNull();
    expect(getRaffleSettings(db)?.publishedAt).toBeNull();
  });
});
