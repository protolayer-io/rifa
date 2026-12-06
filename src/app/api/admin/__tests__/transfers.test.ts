import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createAdminUser, createSession } from '@/lib/auth';
import { resetConfigCache } from '@/lib/config';
import type { Db } from '@/lib/db';
import { createOrder } from '@/lib/orders';
import { resetRateLimits } from '@/lib/rate-limit';
import { getTransferSettings } from '@/lib/transfers';

vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>();
  const holder = { db: actual.createDb(':memory:') };
  return { ...actual, getDb: () => holder.db, __holder: holder };
});

const dbModule = (await import('@/lib/db')) as unknown as { createDb: (p: string) => Db; __holder: { db: Db } };
const settingsRoute = await import('../transfers/route');
const confirmRoute = await import('../orders/[id]/confirm/route');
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

describe('/api/admin/transfers', () => {
  test('guarda los ajustes; inválidos → 400; sin sesión → 401', async () => {
    const res = await settingsRoute.PUT(request('/api/admin/transfers', 'PUT', { enabled: true, reservationHours: 12, receiptWhatsapp: '' }));
    expect(res.status).toBe(200);
    expect(getTransferSettings(dbModule.__holder.db)).toEqual({ enabled: true, reservationHours: 12, receiptWhatsapp: null });
    expect((await settingsRoute.PUT(request('/api/admin/transfers', 'PUT', { enabled: true, reservationHours: 0 }))).status).toBe(400);
    cookie = '';
    expect((await settingsRoute.PUT(request('/api/admin/transfers', 'PUT', { enabled: false, reservationHours: 1 }))).status).toBe(401);
  });
});

describe('POST /api/admin/orders/[id]/confirm', () => {
  test('confirma una reserva por transferencia; una vencida → 409; inexistente → 404', async () => {
    const db = dbModule.__holder.db;
    const base = { buyerName: 'Luis', buyerContact: 'l@x.com', unitPriceCents: 100, startNumber: 1, totalNumbers: 100, paymentKind: 'transfer' as const };
    const order = createOrder(db, { ...base, numbers: [3], reservationMinutes: 60 });
    const old = createOrder(db, { ...base, numbers: [4], reservationMinutes: 60, now: new Date(Date.now() - 2 * 3_600_000) });

    const res = await confirmRoute.POST(request(`/api/admin/orders/${order.id}/confirm`, 'POST'), params(order.id));
    expect(res.status).toBe(200);
    expect((await res.json()).data.status).toBe('paid');

    const expired = await confirmRoute.POST(request(`/api/admin/orders/${old.id}/confirm`, 'POST'), params(old.id));
    expect(expired.status).toBe(409);
    expect((await expired.json()).error).toMatch(/venció/);

    expect((await confirmRoute.POST(request('/api/admin/orders/x/confirm', 'POST'), params('x'))).status).toBe(404);
  });
});
