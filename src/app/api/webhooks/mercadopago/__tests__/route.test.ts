import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { resetConfigCache } from '@/lib/config';

const fetchPayment = vi.fn();

vi.mock('@/lib/mercadopago', () => ({ fetchPayment: (id: string) => fetchPayment(id) }));
const fetchOrderPayment = vi.fn();
vi.mock('@/lib/checkout', () => ({ fetchOrderPayment: (id: string) => fetchOrderPayment(id) }));
vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>();
  const db = actual.createDb(':memory:');
  return { ...actual, getDb: () => db };
});

const { POST } = await import('../route');

function notification(paymentId = '123'): NextRequest {
  return new NextRequest(
    `http://localhost/api/webhooks/mercadopago?data.id=${paymentId}&type=payment`,
    { method: 'POST', body: JSON.stringify({ type: 'payment', data: { id: paymentId } }) },
  );
}

beforeEach(() => {
  delete process.env.MP_WEBHOOK_SECRET;
  resetConfigCache();
  fetchPayment.mockReset();
  fetchOrderPayment.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('POST /api/webhooks/mercadopago', () => {
  test('responde 500 si falla la consulta a Mercado Pago, para que reintente', async () => {
    fetchPayment.mockRejectedValue(new Error('timeout'));

    const res = await POST(notification());

    expect(res.status).toBe(500);
  });

  test('responde 200 si el pago no está aprobado (caso definitivo)', async () => {
    fetchPayment.mockResolvedValue(null);

    const res = await POST(notification());

    expect(res.status).toBe(200);
  });

  test('responde 200 e ignora notificaciones que no son de pagos', async () => {
    const req = new NextRequest('http://localhost/api/webhooks/mercadopago', {
      method: 'POST',
      body: JSON.stringify({ type: 'merchant_order', data: { id: '1' } }),
    });

    const res = await POST(req);

    expect(res.status).toBe(200);
    expect(fetchPayment).not.toHaveBeenCalled();
  });

  test('una notificación "order" (API de Orders) consulta la orden, no el pago', async () => {
    fetchOrderPayment.mockResolvedValue(null);
    const req = new NextRequest('http://localhost/api/webhooks/mercadopago?data.id=ORD01ABC&type=order', {
      method: 'POST',
      body: JSON.stringify({ type: 'order', action: 'order.processed', data: { id: 'ORD01ABC' } }),
    });

    const res = await POST(req);

    expect(res.status).toBe(200);
    expect(fetchOrderPayment).toHaveBeenCalledWith('ORD01ABC');
    expect(fetchPayment).not.toHaveBeenCalled();
  });

  test('un id de orden inválido es definitivo (200): Mercado Pago no reintenta', async () => {
    const { MpOrderError } = await import('@/lib/mp-orders');
    fetchOrderPayment.mockRejectedValue(new MpOrderError('Id de orden de Mercado Pago inválido', 400));
    const req = new NextRequest('http://localhost/api/webhooks/mercadopago?data.id=x&type=order', {
      method: 'POST',
      body: JSON.stringify({ type: 'order', data: { id: 'malo!' } }),
    });

    expect((await POST(req)).status).toBe(200);
  });
});
