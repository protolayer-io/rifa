import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createAdminUser } from '@/lib/auth';
import { resetConfigCache } from '@/lib/config';
import type { Db } from '@/lib/db';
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
const { POST } = await import('../route');
const { POST: LOGOUT } = await import('../../logout/route');
const { GET: ORDERS } = await import('../../orders/route');
const { POST: MANUAL } = await import('../../orders/manual/route');

const ORIGIN = 'http://localhost';

function login(body: object, origin = ORIGIN): NextRequest {
  return new NextRequest(`${ORIGIN}/api/admin/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin, 'x-forwarded-for': '1.2.3.4' },
    body: JSON.stringify(body),
  });
}

function sessionCookie(res: Response): string {
  const header = res.headers.get('set-cookie') ?? '';
  return header.split(';')[0];
}

beforeEach(async () => {
  process.env.ADMIN_KEY = 'clave-admin-de-prueba-larga';
  delete process.env.APP_BASE_URL;
  resetConfigCache();
  resetRateLimits();
  dbModule.__holder.db = dbModule.createDb(':memory:');
  await createAdminUser(dbModule.__holder.db, 'org@example.com', 'clave-segura-123');
});

describe('POST /api/admin/login', () => {
  test('con email y contraseña correctos abre una sesión con cookie segura', async () => {
    const res = await POST(login({ email: 'org@example.com', password: 'clave-segura-123' }));

    expect(res.status).toBe(200);
    const header = res.headers.get('set-cookie') ?? '';
    expect(header).toMatch(/^rifa_session=/);
    expect(header).toMatch(/HttpOnly/i);
    expect(header).toMatch(/SameSite=lax/i);
    expect(header).toMatch(/Max-Age=604800/);
  });

  test('con la contraseña incorrecta responde 401 sin cookie', async () => {
    const res = await POST(login({ email: 'org@example.com', password: 'incorrecta' }));
    expect(res.status).toBe(401);
    expect(res.headers.get('set-cookie')).toBeNull();
  });

  test('la clave de emergencia ADMIN_KEY también abre sesión', async () => {
    const res = await POST(login({ adminKey: 'clave-admin-de-prueba-larga' }));
    expect(res.status).toBe(200);
    expect(sessionCookie(res)).toMatch(/^rifa_session=/);
  });

  test('bloquea después de 10 intentos fallidos', async () => {
    for (let i = 0; i < 10; i++) {
      await POST(login({ email: 'org@example.com', password: `mal-${i}` }));
    }
    const res = await POST(login({ email: 'org@example.com', password: 'clave-segura-123' }));
    expect(res.status).toBe(429);
  });

  test('rechaza un login desde otro sitio (CSRF)', async () => {
    const res = await POST(
      login({ email: 'org@example.com', password: 'clave-segura-123' }, 'https://malo.example'),
    );
    expect(res.status).toBe(403);
  });
});

describe('sesión en el panel', () => {
  async function loggedInCookie(): Promise<string> {
    return sessionCookie(
      await POST(login({ email: 'org@example.com', password: 'clave-segura-123' })),
    );
  }

  test('la cookie da acceso al panel', async () => {
    const cookie = await loggedInCookie();
    const res = await ORDERS(new Request(`${ORIGIN}/api/admin/orders`, { headers: { cookie } }));
    expect(res.status).toBe(200);
  });

  test('un POST del panel con la cookie pero desde otro origen se rechaza (CSRF)', async () => {
    const cookie = await loggedInCookie();
    const res = await MANUAL(
      new NextRequest(`${ORIGIN}/api/admin/orders/manual`, {
        method: 'POST',
        headers: { cookie, origin: 'https://malo.example', 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Ana', numbers: [1] }),
      }),
    );
    expect(res.status).toBe(403);
  });

  test('cerrar sesión invalida la cookie', async () => {
    const cookie = await loggedInCookie();
    const out = await LOGOUT(
      new NextRequest(`${ORIGIN}/api/admin/logout`, {
        method: 'POST',
        headers: { cookie, origin: ORIGIN },
      }),
    );
    expect(out.status).toBe(200);
    expect(out.headers.get('set-cookie')).toMatch(/Max-Age=0|Expires=Thu, 01 Jan 1970/);
    const res = await ORDERS(new Request(`${ORIGIN}/api/admin/orders`, { headers: { cookie } }));
    expect(res.status).toBe(401);
  });

  test('el header Bearer con ADMIN_KEY sigue funcionando (curl, health)', async () => {
    const res = await ORDERS(
      new Request(`${ORIGIN}/api/admin/orders`, {
        headers: { authorization: 'Bearer clave-admin-de-prueba-larga' },
      }),
    );
    expect(res.status).toBe(200);
  });
});
