import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createAdminUser, createSession } from '@/lib/auth';
import { resetConfigCache } from '@/lib/config';
import type { Db } from '@/lib/db';
import { getDonationSettings } from '@/lib/donations';
import { resetRateLimits } from '@/lib/rate-limit';

vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>();
  const holder = { db: actual.createDb(':memory:') };
  return { ...actual, getDb: () => holder.db, __holder: holder };
});

const dbModule = (await import('@/lib/db')) as unknown as { createDb: (p: string) => Db; __holder: { db: Db } };
const { PUT } = await import('../donations/route');
let cookie: string;

const request = (body: unknown) =>
  new NextRequest('http://localhost/api/admin/donations', {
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

describe('PUT /api/admin/donations', () => {
  test('activa y desactiva; body inválido → 400; sin sesión → 401', async () => {
    expect((await PUT(request({ enabled: false }))).status).toBe(200);
    expect(getDonationSettings(dbModule.__holder.db).enabled).toBe(false);
    expect((await PUT(request({ enabled: 'no' }))).status).toBe(400);
    cookie = '';
    expect((await PUT(request({ enabled: true }))).status).toBe(401);
  });
});
