import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createAdminUser, createSession } from '@/lib/auth';
import { resetConfigCache } from '@/lib/config';
import type { Db } from '@/lib/db';
import { resetRateLimits } from '@/lib/rate-limit';
import { getRaffleSettings, invalidateSettingsCache, saveRaffleSettings } from '@/lib/settings';

vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>();
  const holder = { db: actual.createDb(':memory:') };
  return { ...actual, getDb: () => holder.db, __holder: holder };
});

const dbModule = (await import('@/lib/db')) as unknown as {
  createDb: (p: string) => Db;
  __holder: { db: Db };
};
const { POST } = await import('../publish/route');
const ORIGIN = 'http://localhost';
let cookie: string;

function publish(): NextRequest {
  return new NextRequest(`${ORIGIN}/api/setup/publish`, {
    method: 'POST',
    headers: { cookie, origin: ORIGIN },
  });
}

beforeEach(async () => {
  process.env.MP_ACCESS_TOKEN = 'APP_USR-del-dueno';
  resetConfigCache();
  resetRateLimits();
  invalidateSettingsCache();
  dbModule.__holder.db = dbModule.createDb(':memory:');
  const user = await createAdminUser(dbModule.__holder.db, 'org@example.com', 'clave-segura-123');
  cookie = `rifa_session=${createSession(dbModule.__holder.db, user.id)}`;
});

describe('POST /api/setup/publish', () => {
  test('publica la rifa y marca la configuración como completa', async () => {
    saveRaffleSettings(dbModule.__holder.db, {
      raffleName: 'Rifa',
      pricePerNumberArs: 100,
      startNumber: 1,
      totalNumbers: 10,
    });

    const res = await POST(publish());

    expect(res.status).toBe(200);
    const settings = getRaffleSettings(dbModule.__holder.db);
    expect(settings?.publishedAt).not.toBeNull();
    expect(settings?.setupCompletedAt).not.toBeNull();
  });

  test('sin los datos de la rifa no publica', async () => {
    const res = await POST(publish());
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/paso 2/);
  });

  test('sin Mercado Pago no publica', async () => {
    delete process.env.MP_ACCESS_TOKEN;
    resetConfigCache();
    saveRaffleSettings(dbModule.__holder.db, {
      raffleName: 'Rifa',
      pricePerNumberArs: 100,
      startNumber: 1,
      totalNumbers: 10,
    });
    const res = await POST(publish());
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/paso 3/);
  });

  test('sin sesión responde 401', async () => {
    cookie = '';
    expect((await POST(publish())).status).toBe(401);
  });
});
