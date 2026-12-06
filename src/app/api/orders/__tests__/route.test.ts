import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { resetConfigCache } from '@/lib/config';
import { resetRateLimits } from '@/lib/rate-limit';
import { saveDraw } from '@/lib/draw';
import { getOrder } from '@/lib/orders';
import { addPaymentMethod } from '@/lib/payment-methods';
import { saveTransferSettings } from '@/lib/transfers';
import { saveRaffleSettings, setPublished } from '@/lib/settings';

vi.mock('@/lib/mercadopago', () => ({
  createRafflePreference: async () => ({ id: 'pref', initPoint: 'https://mp.example/x' }),
  createDynamicQrOrder: async () => null,
}));
vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>();
  const holder = { db: actual.createDb(':memory:') };
  return { ...actual, getDb: () => holder.db, __holder: holder };
});

const dbModule = (await import('@/lib/db')) as unknown as {
  createDb: (p: string) => import('@/lib/db').Db;
  __holder: { db: import('@/lib/db').Db };
};
const { POST } = await import('../route');

function orderRequest(numbers: number[], contact: string, xff = '1.2.3.4'): NextRequest {
  return new NextRequest('http://localhost/api/orders', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': xff },
    body: JSON.stringify({ name: 'Ana', contact, numbers }),
  });
}

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

beforeEach(() => {
  delete process.env.TRUSTED_PROXY_HOPS;
  delete process.env.MAX_NUMBERS_PER_ORDER;
  resetConfigCache();
  resetRateLimits();
  dbModule.__holder.db = dbModule.createDb(':memory:');
  saveRaffleSettings(dbModule.__holder.db, {
    raffleName: 'Rifa de prueba',
    pricePerNumberArs: 1000,
    startNumber: 1,
    totalNumbers: 100,
  });
  setPublished(dbModule.__holder.db, true);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

describe('POST /api/orders', () => {
  test('si la rifa no está publicada responde 503', async () => {
    setPublished(dbModule.__holder.db, false);

    const res = await POST(orderRequest([1], 'a@example.com'));

    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/no está abierta/);
  });

  test('pasada la hora del sorteo (con pausa automática) responde 409', async () => {
    saveDraw(dbModule.__holder.db, { drawAt: '2020-01-01T21:00', autoPause: true });

    const res = await POST(orderRequest([1], 'a@example.com'));

    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/sorteo/);
  });

  test('con la pausa automática desactivada se sigue vendiendo después de la hora', async () => {
    saveDraw(dbModule.__holder.db, { drawAt: '2020-01-01T21:00', autoPause: false });

    expect((await POST(orderRequest([1], 'a@example.com'))).status).toBe(201);
  });

  test('reserva por transferencia: dura las horas configuradas y no pasa por Mercado Pago', async () => {
    const db = dbModule.__holder.db;
    addPaymentMethod(db, { region: 'VE', kind: 'pago_movil', fields: { bank: 'Banesco', phone: '0414' } });
    saveTransferSettings(db, { enabled: true, reservationHours: 48, receiptWhatsapp: '+54 9 11 5555-6666' });
    const req = new NextRequest('http://localhost/api/orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '1.2.3.4' },
      body: JSON.stringify({ name: 'Luis', contact: 'luis@example.com', numbers: [7], payWith: 'transfer' }),
    });

    const res = await POST(req);

    expect(res.status).toBe(201);
    const { data } = await res.json();
    expect(data).toMatchObject({ payWith: 'transfer', numbers: [7], orderCode: data.orderId.slice(0, 8).toUpperCase() });
    expect(data.receiptUrl).toMatch(/^https:\/\/wa\.me\/5491155556666\?text=/);
    expect(data.initPoint).toBeUndefined();
    const hours = (new Date(data.expiresAt).getTime() - Date.now()) / 3_600_000;
    expect(hours).toBeGreaterThan(47.9);
    expect(getOrder(db, data.orderId)?.paymentKind).toBe('transfer');
  });

  test('si las transferencias no están activas responde 409', async () => {
    const req = new NextRequest('http://localhost/api/orders', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': '1.2.3.4' },
      body: JSON.stringify({ name: 'Luis', contact: 'luis@example.com', numbers: [7], payWith: 'transfer' }),
    });
    expect((await POST(req)).status).toBe(409);
  });

  test('una IP no puede reservar toda la rifa con varias órdenes', async () => {
    const first = await POST(orderRequest(range(1, 20), 'a@example.com'));
    const second = await POST(orderRequest(range(21, 40), 'b@example.com'));

    expect(first.status).toBe(201);
    expect(second.status).toBe(429);
    expect((await second.json()).error).toMatch(/números reservados/);
  });

  test('IPs distintas no comparten el límite', async () => {
    const a = await POST(orderRequest(range(1, 20), 'a@example.com', '1.1.1.1'));
    const b = await POST(orderRequest(range(21, 40), 'b@example.com', '2.2.2.2'));

    expect(a.status).toBe(201);
    expect(b.status).toBe(201);
  });

  test('sin IP (TRUSTED_PROXY_HOPS=0) los visitantes no comparten un cupo global', async () => {
    process.env.TRUSTED_PROXY_HOPS = '0';
    resetConfigCache();

    const statuses = [];
    for (let i = 0; i < 8; i++) {
      const res = await POST(orderRequest([i + 1], `persona${i}@example.com`));
      statuses.push(res.status);
    }

    expect(statuses.every((s) => s === 201)).toBe(true);
  });

  test('el mismo contacto queda limitado aunque cambie de IP', async () => {
    const statuses = [];
    for (let i = 0; i < 6; i++) {
      const res = await POST(orderRequest([i + 1], 'mismo@example.com', `10.0.0.${i}`));
      statuses.push(res.status);
    }

    expect(statuses.at(-1)).toBe(429);
  });
});
