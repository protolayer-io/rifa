import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createAdminUser, createSession } from '@/lib/auth';
import { resetConfigCache } from '@/lib/config';
import type { Db } from '@/lib/db';
import { createOrder } from '@/lib/orders';
import { resetRateLimits } from '@/lib/rate-limit';
import { getRaffleSettings, invalidateSettingsCache } from '@/lib/settings';

vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>();
  const holder = { db: actual.createDb(':memory:') };
  return { ...actual, getDb: () => holder.db, __holder: holder };
});

const dbModule = (await import('@/lib/db')) as unknown as {
  createDb: (p: string) => Db;
  __holder: { db: Db };
};
const { GET, PUT } = await import('../route');

const ORIGIN = 'http://localhost';
const VALID = {
  raffleName: 'Rifa del Club',
  raffleDescription: 'Para el techo',
  pricePerNumberArs: 1500,
  startNumber: 1,
  totalNumbers: 100,
  reservationMinutes: 15,
  maxNumbersPerOrder: 20,
};
let cookie: string;

function put(body: object, headers: Record<string, string> = {}): NextRequest {
  return new NextRequest(`${ORIGIN}/api/admin/settings`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json', origin: ORIGIN, cookie, ...headers },
    body: JSON.stringify(body),
  });
}

beforeEach(async () => {
  process.env.ADMIN_KEY = 'clave-admin-de-prueba-larga';
  resetConfigCache();
  resetRateLimits();
  invalidateSettingsCache();
  dbModule.__holder.db = dbModule.createDb(':memory:');
  const user = await createAdminUser(dbModule.__holder.db, 'org@example.com', 'clave-segura-123');
  cookie = `rifa_session=${createSession(dbModule.__holder.db, user.id)}`;
});

describe('/api/admin/settings', () => {
  test('sin sesión responde 401', async () => {
    const res = await PUT(put(VALID, { cookie: '' }));
    expect(res.status).toBe(401);
  });

  test('guarda la configuración y la devuelve con el número final', async () => {
    const res = await PUT(put(VALID));

    expect(res.status).toBe(200);
    expect((await res.json()).data).toMatchObject({ lastNumber: 100, unitPriceCents: 150_000 });
    expect(getRaffleSettings(dbModule.__holder.db)?.raffleName).toBe('Rifa del Club');
  });

  test('GET devuelve la configuración guardada (o null)', async () => {
    const empty = await GET(new Request(`${ORIGIN}/api/admin/settings`, { headers: { cookie } }));
    expect((await empty.json()).data).toBeNull();

    await PUT(put(VALID));
    const res = await GET(new Request(`${ORIGIN}/api/admin/settings`, { headers: { cookie } }));
    expect((await res.json()).data).toMatchObject({ raffleName: 'Rifa del Club' });
  });

  test('datos inválidos → 400 con el mensaje para el organizador', async () => {
    const res = await PUT(put({ ...VALID, totalNumbers: 1 }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/cantidad de números/i);
  });

  test('no deja achicar el rango si quedan afuera números vendidos → 409', async () => {
    await PUT(put(VALID));
    createOrder(dbModule.__holder.db, {
      buyerName: 'Ana',
      buyerContact: 'ana@example.com',
      numbers: [99],
      unitPriceCents: 150_000,
      startNumber: 1,
      totalNumbers: 100,
      reservationMinutes: 15,
    });

    const res = await PUT(put({ ...VALID, totalNumbers: 50 }));

    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/99/);
  });

  test('rechaza un cambio desde otro sitio (CSRF)', async () => {
    const res = await PUT(put(VALID, { origin: 'https://malo.example' }));
    expect(res.status).toBe(403);
  });
});
