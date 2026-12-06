import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { resetConfigCache } from '@/lib/config';
import { saveDonationSettings } from '@/lib/donations';
import { getOrder } from '@/lib/orders';
import { resetRateLimits } from '@/lib/rate-limit';
import { saveRaffleSettings, setPublished } from '@/lib/settings';

const createPreference = vi.fn(async (input: { numbers: number[] }) => (void input, { id: 'pref', initPoint: 'https://mp.example/x' }));
vi.mock('@/lib/mercadopago', () => ({
  createRafflePreference: (input: { numbers: number[] }) => createPreference(input),
  createDynamicQrOrder: async () => ({ qrData: '000201qr', inStoreOrderId: 'x' }),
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

const donate = (body: object, ip = '1.2.3.4') =>
  POST(
    new NextRequest('http://localhost/api/donations', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
      body: JSON.stringify(body),
    }),
  );

beforeEach(() => {
  resetConfigCache();
  resetRateLimits();
  createPreference.mockClear();
  dbModule.__holder.db = dbModule.createDb(':memory:');
  saveRaffleSettings(dbModule.__holder.db, { raffleName: 'Rifa', pricePerNumberArs: 1000, startNumber: 1, totalNumbers: 100 });
  setPublished(dbModule.__holder.db, true);
});

describe('POST /api/donations', () => {
  test('crea la donación y el cobro (QR y link), sin números', async () => {
    const res = await donate({ name: 'Marta', amountArs: 5000 });

    expect(res.status).toBe(201);
    const { data } = await res.json();
    expect(data).toMatchObject({ numbers: [], totalAmountCents: 500000, initPoint: 'https://mp.example/x', qrData: '000201qr', kind: 'donation' });
    expect(createPreference).toHaveBeenCalledWith(expect.objectContaining({ numbers: [], totalAmountCents: 500000 }));
    expect(getOrder(dbModule.__holder.db, data.orderId)?.kind).toBe('donation');
  });

  test('monto inválido → 400 con el mensaje', async () => {
    const res = await donate({ name: 'Marta', amountArs: 10 });
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/mínimo/);
  });

  test('desactivadas → 409; rifa sin publicar → 503', async () => {
    saveDonationSettings(dbModule.__holder.db, { enabled: false });
    expect((await donate({ name: 'Marta', amountArs: 5000 })).status).toBe(409);
    saveDonationSettings(dbModule.__holder.db, { enabled: true });
    setPublished(dbModule.__holder.db, false);
    expect((await donate({ name: 'Marta', amountArs: 5000 })).status).toBe(503);
  });

  test('limita los intentos por IP', async () => {
    for (let i = 0; i < 5; i++) await donate({ anonymous: true, amountArs: 1000 });
    expect((await donate({ anonymous: true, amountArs: 1000 })).status).toBe(429);
  });
});
