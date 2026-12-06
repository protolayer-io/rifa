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
const list = await import('../updates/route');
const item = await import('../updates/[id]/route');
const ORIGIN = 'http://localhost';
let cookie: string;

const request = (path: string, method: string, body?: object) =>
  new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers: { cookie, origin: ORIGIN, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
const params = (id: string) => ({ params: Promise.resolve({ id }) });

beforeEach(async () => {
  resetConfigCache();
  resetRateLimits();
  dbModule.__holder.db = dbModule.createDb(':memory:');
  const user = await createAdminUser(dbModule.__holder.db, 'org@example.com', 'clave-segura-123');
  cookie = `rifa_session=${createSession(dbModule.__holder.db, user.id)}`;
});

describe('/api/admin/updates', () => {
  test('publicar, listar, editar y borrar', async () => {
    const created = await list.POST(request('/api/admin/updates', 'POST', { body: 'Ana salió de terapia' }));
    expect(created.status).toBe(200);
    const { id } = (await created.json()).data;
    expect((await (await list.GET(request('/api/admin/updates', 'GET'))).json()).data).toHaveLength(1);
    const edited = await item.PUT(request(`/api/admin/updates/${id}`, 'PUT', { body: 'Ana ya está en casa' }), params(id));
    expect((await edited.json()).data.body).toBe('Ana ya está en casa');
    expect((await item.DELETE(request(`/api/admin/updates/${id}`, 'DELETE'), params(id))).status).toBe(200);
    expect((await item.DELETE(request(`/api/admin/updates/${id}`, 'DELETE'), params(id))).status).toBe(404);
  });

  test('vacía → 400; editar inexistente → 404; sin sesión → 401', async () => {
    expect((await list.POST(request('/api/admin/updates', 'POST', { body: ' ' }))).status).toBe(400);
    expect((await item.PUT(request('/api/admin/updates/x', 'PUT', { body: 'x' }), params('x'))).status).toBe(404);
    cookie = '';
    expect((await list.POST(request('/api/admin/updates', 'POST', { body: 'x' }))).status).toBe(401);
  });
});
