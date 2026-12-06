import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import type { Db } from '@/lib/db';
import { createOrder, getOrder } from '@/lib/orders';

const findApprovedPayment = vi.fn();
let activeToken: string | null = 'token-de-prueba';
vi.mock('@/lib/checkout', () => ({ findApprovedPayment: (db: Db, id: string) => findApprovedPayment(db, id) }));
vi.mock('@/lib/mp-connection', () => ({ getActiveAccessToken: () => activeToken }));
vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>();
  const holder = { db: actual.createDb(':memory:') };
  return { ...actual, getDb: () => holder.db, __holder: holder };
});

const dbModule = (await import('@/lib/db')) as unknown as { createDb: (p: string) => Db; __holder: { db: Db } };
const { GET } = await import('../route');

const status = (id: string) => GET(new NextRequest(`http://localhost/api/orders/${id}/status`), { params: Promise.resolve({ id }) });

function order(paymentKind: 'mercadopago' | 'transfer' = 'mercadopago') {
  return createOrder(dbModule.__holder.db, { buyerName: 'Ana', buyerContact: 'a@b.com', numbers: [1], unitPriceCents: 100000, startNumber: 1, totalNumbers: 10, reservationMinutes: 15, paymentKind });
}

beforeEach(() => {
  dbModule.__holder.db = dbModule.createDb(':memory:');
  findApprovedPayment.mockReset();
  activeToken = 'token-de-prueba';
});

describe('GET /api/orders/[id]/status', () => {
  test('con la cuenta conectada (sin MP_ACCESS_TOKEN) busca el pago y marca la orden pagada', async () => {
    const created = order();
    findApprovedPayment.mockResolvedValue({ id: 'PAY-1', externalReference: created.id, transactionAmount: 1000 });

    const res = await status(created.id);

    expect((await res.json()).data.status).toBe('paid');
    expect(getOrder(dbModule.__holder.db, created.id)?.mpPaymentId).toBe('PAY-1');
  });

  test('sin Mercado Pago conectado o en reservas por transferencia no consulta', async () => {
    activeToken = null;
    await status(order().id);
    activeToken = 'token-de-prueba';
    const transfer = createOrder(dbModule.__holder.db, { buyerName: 'Luis', buyerContact: 'l@b.com', numbers: [2], unitPriceCents: 100, startNumber: 1, totalNumbers: 10, reservationMinutes: 60, paymentKind: 'transfer' });
    await status(transfer.id);
    expect(findApprovedPayment).not.toHaveBeenCalled();
  });

  test('orden inexistente → 404', async () => {
    expect((await status('no-existe')).status).toBe(404);
  });
});
