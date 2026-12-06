import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createAdminUser, createSession } from '@/lib/auth';
import { resetConfigCache } from '@/lib/config';
import type { Db } from '@/lib/db';
import { getDraw } from '@/lib/draw';
import { createOrder, markOrderPaid } from '@/lib/orders';
import { resetRateLimits } from '@/lib/rate-limit';
import { saveRaffleSettings } from '@/lib/settings';

vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>();
  const holder = { db: actual.createDb(':memory:') };
  return { ...actual, getDb: () => holder.db, __holder: holder };
});

const dbModule = (await import('@/lib/db')) as unknown as { createDb: (p: string) => Db; __holder: { db: Db } };
const drawRoute = await import('../draw/route');
const winnerRoute = await import('../draw/winner/route');
const ORIGIN = 'http://localhost';
let cookie: string;

const request = (path: string, method: string, body?: object) =>
  new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers: { cookie, origin: ORIGIN, 'content-type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });

beforeEach(async () => {
  resetConfigCache();
  resetRateLimits();
  const db = dbModule.createDb(':memory:');
  dbModule.__holder.db = db;
  saveRaffleSettings(db, { raffleName: 'Rifa', pricePerNumberArs: 100, startNumber: 1, totalNumbers: 100 });
  const user = await createAdminUser(db, 'org@example.com', 'clave-segura-123');
  cookie = `rifa_session=${createSession(db, user.id)}`;
});

describe('/api/admin/draw', () => {
  test('guarda premio y fecha', async () => {
    const res = await drawRoute.PUT(request('/api/admin/draw', 'PUT', { prize: 'Bici', drawAt: '2026-12-24T21:00', autoPause: true }));
    expect(res.status).toBe(200);
    expect(getDraw(dbModule.__holder.db)).toMatchObject({ prize: 'Bici', drawAt: '2026-12-25T00:00:00.000Z' });
  });

  test('fecha inválida → 400', async () => {
    const res = await drawRoute.PUT(request('/api/admin/draw', 'PUT', { drawAt: 'mañana' }));
    expect(res.status).toBe(400);
  });

  test('sin sesión → 401', async () => {
    cookie = '';
    expect((await drawRoute.PUT(request('/api/admin/draw', 'PUT', {}))).status).toBe(401);
  });
});

describe('/api/admin/draw/winner', () => {
  test('carga el ganador y devuelve quién lo compró; null lo borra', async () => {
    const db = dbModule.__holder.db;
    const order = createOrder(db, { buyerName: 'Juana', buyerContact: '1155556666', numbers: [37], unitPriceCents: 10000, startNumber: 1, totalNumbers: 100, reservationMinutes: 15 });
    markOrderPaid(db, order.id, 'p1');

    const res = await winnerRoute.PUT(request('/api/admin/draw/winner', 'PUT', { number: 37 }));
    expect(res.status).toBe(200);
    expect((await res.json()).data).toEqual({ number: 37, buyerName: 'Juana', buyerContact: '1155556666' });

    expect((await winnerRoute.PUT(request('/api/admin/draw/winner', 'PUT', { number: null }))).status).toBe(200);
    expect(getDraw(db).winningNumber).toBeNull();
  });

  test('número sin vender → 400', async () => {
    const res = await winnerRoute.PUT(request('/api/admin/draw/winner', 'PUT', { number: 5 }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/no está vendido/);
  });
});
