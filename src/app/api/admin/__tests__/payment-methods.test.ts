import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createAdminUser, createSession } from '@/lib/auth';
import { resetConfigCache } from '@/lib/config';
import type { Db } from '@/lib/db';
import { resetRateLimits } from '@/lib/rate-limit';

vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>();
  const holder = { db: actual.createDb(':memory:') };
  return { ...actual, getDb: () => holder.db, __holder: holder };
});

const dbModule = (await import('@/lib/db')) as unknown as { createDb: (p: string) => Db; __holder: { db: Db } };
const list = await import('../payment-methods/route');
const item = await import('../payment-methods/[id]/route');
const ORIGIN = 'http://localhost';
let cookie: string;

const request = (path: string, method: string, body?: object) =>
  new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers: { cookie, origin: ORIGIN, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
const params = (id: string) => ({ params: Promise.resolve({ id }) });
const ZELLE = { region: 'INT', kind: 'zelle', fields: { account: 'ayuda@example.com' } };

beforeEach(async () => {
  resetConfigCache();
  resetRateLimits();
  dbModule.__holder.db = dbModule.createDb(':memory:');
  const user = await createAdminUser(dbModule.__holder.db, 'org@example.com', 'clave-segura-123');
  cookie = `rifa_session=${createSession(dbModule.__holder.db, user.id)}`;
});

describe('/api/admin/payment-methods', () => {
  test('agregar, listar, editar y borrar', async () => {
    const created = await list.POST(request('/api/admin/payment-methods', 'POST', ZELLE));
    expect(created.status).toBe(200);
    const { id } = (await created.json()).data;

    expect((await (await list.GET(request('/api/admin/payment-methods', 'GET'))).json()).data).toHaveLength(1);

    const edited = await item.PUT(request(`/api/admin/payment-methods/${id}`, 'PUT', { ...ZELLE, holder: 'Ana' }), params(id));
    expect((await edited.json()).data).toMatchObject({ holder: 'Ana' });

    expect((await item.DELETE(request(`/api/admin/payment-methods/${id}`, 'DELETE'), params(id))).status).toBe(200);
    expect((await item.DELETE(request(`/api/admin/payment-methods/${id}`, 'DELETE'), params(id))).status).toBe(404);
  });

  test('datos inválidos → 400 con el mensaje; editar uno que no existe → 404', async () => {
    const res = await list.POST(request('/api/admin/payment-methods', 'POST', { region: 'INT', kind: 'zelle', fields: {} }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/Zelle/);
    expect((await item.PUT(request('/api/admin/payment-methods/x', 'PUT', ZELLE), params('x'))).status).toBe(404);
  });

  test('sin sesión → 401', async () => {
    cookie = '';
    expect((await list.POST(request('/api/admin/payment-methods', 'POST', ZELLE))).status).toBe(401);
  });
});
