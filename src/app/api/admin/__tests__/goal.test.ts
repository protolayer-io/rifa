import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createAdminUser, createSession } from '@/lib/auth';
import { resetConfigCache } from '@/lib/config';
import type { Db } from '@/lib/db';
import { getGoal } from '@/lib/goal';
import { resetRateLimits } from '@/lib/rate-limit';

vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>();
  const holder = { db: actual.createDb(':memory:') };
  return { ...actual, getDb: () => holder.db, __holder: holder };
});

const dbModule = (await import('@/lib/db')) as unknown as { createDb: (p: string) => Db; __holder: { db: Db } };
const { PUT } = await import('../goal/route');
let cookie: string;

const request = (body: unknown) =>
  new NextRequest('http://localhost/api/admin/goal', {
    method: 'PUT',
    headers: { cookie, origin: 'http://localhost', 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });

beforeEach(async () => {
  resetConfigCache();
  resetRateLimits();
  dbModule.__holder.db = dbModule.createDb(':memory:');
  const user = await createAdminUser(dbModule.__holder.db, 'org@example.com', 'clave-segura-123');
  cookie = `rifa_session=${createSession(dbModule.__holder.db, user.id)}`;
});

describe('PUT /api/admin/goal', () => {
  test('guarda la meta; inválida → 400 con mensaje; sin sesión → 401', async () => {
    expect((await PUT(request({ goalArs: 300000, showAmount: true }))).status).toBe(200);
    expect(getGoal(dbModule.__holder.db).goalCents).toBe(30000000);
    const bad = await PUT(request({ goalArs: 0, showAmount: true }));
    expect(bad.status).toBe(400);
    expect((await bad.json()).error).toMatch(/mayor a cero/);
    cookie = '';
    expect((await PUT(request({ goalArs: null, showAmount: true }))).status).toBe(401);
  });
});
