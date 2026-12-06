import { NextRequest } from 'next/server';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { createAdminUser, createSession } from '@/lib/auth';
import { resetConfigCache } from '@/lib/config';
import type { Db } from '@/lib/db';
import { getMpStatus } from '@/lib/mp-connection';
import { resetRateLimits } from '@/lib/rate-limit';

vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>();
  const holder = { db: actual.createDb(':memory:') };
  return { ...actual, getDb: () => holder.db, __holder: holder };
});

const dbModule = (await import('@/lib/db')) as unknown as {
  createDb: (p: string) => Db;
  __holder: { db: Db };
};
const { POST } = await import('../credentials/route');

const BASE = 'https://rifa.example';
const TOKEN = 'APP_USR-1234567890123456-120612-abcdef-241983636';
let session: string;

function post(body: object, cookie = `rifa_session=${session}`): NextRequest {
  return new NextRequest(`${BASE}/api/mercadopago/credentials`, {
    method: 'POST',
    headers: { cookie, origin: BASE, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(async () => {
  for (const name of ['MP_CLIENT_ID', 'MP_CLIENT_SECRET', 'ENCRYPTION_KEY', 'MP_ACCESS_TOKEN']) {
    delete process.env[name];
  }
  process.env.APP_BASE_URL = BASE;
  process.env.MP_API_BASE_URL = 'https://api.mp';
  // Base en memoria: la clave generada no se escribe en ./data del repo.
  process.env.DATABASE_PATH = ':memory:';
  resetConfigCache();
  resetRateLimits();
  dbModule.__holder.db = dbModule.createDb(':memory:');
  const user = await createAdminUser(dbModule.__holder.db, 'org@example.com', 'clave-segura-123');
  session = createSession(dbModule.__holder.db, user.id);
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.DATABASE_PATH;
});

function stubProfile(status: number, body: object) {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(body), { status })));
}

describe('POST /api/mercadopago/credentials', () => {
  test('sin la aplicación OAuth ni ENCRYPTION_KEY, conecta la cuenta con el Access Token', async () => {
    stubProfile(200, { id: 241983636, nickname: 'CLUB', email: 'club@example.com' });

    const res = await POST(post({ accessToken: TOKEN }));

    expect(res.status).toBe(200);
    expect((await res.json()).data).toEqual({ nickname: 'CLUB', email: 'club@example.com' });
    expect(getMpStatus()).toMatchObject({ kind: 'connected', source: 'manual', nickname: 'CLUB' });
  });

  test('formato inválido → 400 sin consultar a Mercado Pago', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    const res = await POST(post({ accessToken: 'mi-clave' }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/APP_USR-/);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  test('Mercado Pago caído → 502 con mensaje para reintentar', async () => {
    stubProfile(503, { message: 'unavailable' });
    const res = await POST(post({ accessToken: TOKEN }));
    expect(res.status).toBe(502);
    expect((await res.json()).error).toMatch(/intentá de nuevo/);
  });

  test('credencial rechazada por Mercado Pago → 422', async () => {
    stubProfile(401, { message: 'invalid_token' });
    const res = await POST(post({ accessToken: TOKEN }));
    expect(res.status).toBe(422);
    expect(getMpStatus()).toMatchObject({ kind: 'not_connected' });
  });

  test('sin sesión → 401', async () => {
    const res = await POST(post({ accessToken: TOKEN }, ''));
    expect(res.status).toBe(401);
  });
});

describe('getMpStatus', () => {
  test('sin la aplicación OAuth avisa que el botón no está, pero ya no exige ENCRYPTION_KEY', () => {
    expect(getMpStatus()).toEqual({
      kind: 'not_connected',
      oauthAvailable: false,
      missingVariables: ['MP_CLIENT_ID', 'MP_CLIENT_SECRET'],
    });
  });
});
