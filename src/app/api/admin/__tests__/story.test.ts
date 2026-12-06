import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createAdminUser, createSession } from '@/lib/auth';
import { resetConfigCache } from '@/lib/config';
import type { Db } from '@/lib/db';
import { resetRateLimits } from '@/lib/rate-limit';
import { getStory } from '@/lib/story';

vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>();
  const holder = { db: actual.createDb(':memory:') };
  return { ...actual, getDb: () => holder.db, __holder: holder };
});

const dbModule = (await import('@/lib/db')) as unknown as {
  createDb: (p: string) => Db;
  __holder: { db: Db };
};
const { GET, PUT } = await import('../story/route');
const ORIGIN = 'http://localhost';
let cookie: string;

const request = (method: string, body?: object) =>
  new NextRequest(`${ORIGIN}/api/admin/story`, {
    method,
    headers: { cookie, origin: ORIGIN, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });

beforeEach(async () => {
  resetConfigCache();
  resetRateLimits();
  dbModule.__holder.db = dbModule.createDb(':memory:');
  const user = await createAdminUser(dbModule.__holder.db, 'org@example.com', 'clave-segura-123');
  cookie = `rifa_session=${createSession(dbModule.__holder.db, user.id)}`;
});

describe('/api/admin/story', () => {
  test('guarda y devuelve la historia', async () => {
    const res = await PUT(request('PUT', { beneficiaryName: 'Ana', beneficiaryAge: 67, story: 'Hola' }));
    expect(res.status).toBe(200);
    expect(getStory(dbModule.__holder.db)).toMatchObject({ beneficiaryName: 'Ana', beneficiaryAge: 67 });
    expect((await (await GET(request('GET'))).json()).data).toMatchObject({ story: 'Hola' });
  });

  test('datos inválidos → 400 con el mensaje', async () => {
    const res = await PUT(request('PUT', { beneficiaryAge: 500 }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/edad/);
  });

  test('sin sesión → 401', async () => {
    cookie = '';
    expect((await PUT(request('PUT', { story: 'x' }))).status).toBe(401);
  });
});
