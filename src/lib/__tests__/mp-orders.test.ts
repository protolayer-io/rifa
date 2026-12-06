import { describe, expect, test, vi } from 'vitest';
import {
  buildOnlineOrderBody,
  buildQrOrderBody,
  createMpOrder,
  expirationDuration,
  getMpOrder,
  MpOrderError,
  toApprovedPayment,
} from '../mp-orders';

const NOW = new Date('2026-12-06T15:00:00Z');
const INPUT = {
  orderId: '11111111-2222-3333-4444-555555555555',
  numbers: [7, 12],
  totalAmountCents: 500050,
  expiresAtIso: new Date(NOW.getTime() + 15 * 60_000).toISOString(),
};

describe('expirationDuration', () => {
  test('minutos enteros hacia abajo (nunca vence después de la reserva), mínimo 1', () => {
    expect(expirationDuration(INPUT.expiresAtIso, NOW)).toBe('PT15M');
    expect(expirationDuration(new Date(NOW.getTime() + 90_000).toISOString(), NOW)).toBe('PT1M');
    expect(expirationDuration(new Date(NOW.getTime() - 1000).toISOString(), NOW)).toBe('PT1M');
    expect(expirationDuration(new Date(NOW.getTime() + 48 * 3_600_000).toISOString(), NOW)).toBe('PT2880M');
  });
});

describe('buildOnlineOrderBody (Checkout Pro)', () => {
  test('monto como texto, referencia, vencimiento, sin medios offline y URLs de vuelta', () => {
    const body = buildOnlineOrderBody(INPUT, { raffleName: 'Rifa del Comedor', appBaseUrl: 'https://rifa.example.org' }, NOW);
    expect(body).toMatchObject({
      type: 'online',
      processing_mode: 'manual',
      capture_mode: 'automatic_async',
      external_reference: INPUT.orderId,
      total_amount: '5000.50',
      expiration_time: 'PT15M',
      items: [{ title: 'Rifa del Comedor — números 7, 12', unit_price: '5000.50', quantity: 1 }],
      config: {
        payment_method: { not_allowed_types: ['ticket', 'atm'] },
        online: {
          success_url: `https://rifa.example.org/?order=${INPUT.orderId}`,
          auto_return: 'approved',
        },
      },
    });
  });

  test('con una URL local no pide auto_return (Mercado Pago la rechaza)', () => {
    const body = buildOnlineOrderBody(INPUT, { raffleName: 'R', appBaseUrl: 'http://localhost:3000' }, NOW);
    expect(body.config.online.auto_return).toBeUndefined();
  });
});

describe('buildQrOrderBody', () => {
  test('QR dinámico en la caja, con el pago por el total', () => {
    expect(buildQrOrderBody(INPUT, { raffleName: 'R', posExternalId: 'RIFASOLIDARIA1' }, NOW)).toMatchObject({
      type: 'qr',
      external_reference: INPUT.orderId,
      total_amount: '5000.50',
      expiration_time: 'PT15M',
      config: { qr: { external_pos_id: 'RIFASOLIDARIA1', mode: 'dynamic' } },
      transactions: { payments: [{ amount: '5000.50' }] },
    });
  });
});

describe('cliente HTTP', () => {
  const conn = { apiBaseUrl: 'https://mp.test', accessToken: 'token-de-prueba' };

  test('crea la orden con token e idempotencia', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ id: 'ORD01', checkout_url: 'https://pagar' }), { status: 201 }));
    const order = await createMpOrder(conn, { type: 'online' }, 'clave-1', fetchImpl);
    expect(order).toMatchObject({ id: 'ORD01', checkout_url: 'https://pagar' });
    expect(fetchImpl).toHaveBeenCalledWith('https://mp.test/v1/orders', expect.objectContaining({
      method: 'POST',
      headers: expect.objectContaining({ Authorization: `Bearer ${conn.accessToken}`, 'X-Idempotency-Key': 'clave-1' }),
    }));
  });

  test('un error de Mercado Pago lleva el estado y el código, nunca el token', async () => {
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({ errors: [{ code: 'pos_not_found' }] }), { status: 400 }));
    const error = await createMpOrder(conn, {}, 'k', fetchImpl).catch((e) => e);
    expect(error).toBeInstanceOf(MpOrderError);
    expect(error.status).toBe(400);
    expect(error.message).toContain('pos_not_found');
    expect(error.message).not.toContain(conn.accessToken);
  });

  test('consulta una orden; 404 devuelve null; id inválido se rechaza', async () => {
    const found = vi.fn(async () => new Response(JSON.stringify({ id: 'ORD01', status: 'created' })));
    expect(await getMpOrder(conn, 'ORD01', found)).toMatchObject({ status: 'created' });
    expect(found).toHaveBeenCalledWith('https://mp.test/v1/orders/ORD01', expect.anything());
    const missing = vi.fn(async () => new Response('{}', { status: 404 }));
    expect(await getMpOrder(conn, 'ORD02', missing)).toBeNull();
    await expect(getMpOrder(conn, '../x', found)).rejects.toThrow(MpOrderError);
  });
});

describe('toApprovedPayment', () => {
  test('solo una orden procesada cuenta como pago, con el id del pago y lo cobrado', () => {
    const processed = {
      id: 'ORD01',
      status: 'processed',
      external_reference: INPUT.orderId,
      total_paid_amount: '5000.50',
      transactions: { payments: [{ id: 'PAY01', status: 'processed' }] },
    };
    expect(toApprovedPayment(processed)).toEqual({ id: 'PAY01', externalReference: INPUT.orderId, transactionAmount: 5000.5 });
    expect(toApprovedPayment({ ...processed, transactions: undefined })).toMatchObject({ id: 'ORD01' });
    expect(toApprovedPayment({ ...processed, status_detail: 'accredited' })).toMatchObject({ id: 'PAY01' });
    expect(toApprovedPayment({ ...processed, status_detail: 'partially_refunded' })).toBeNull();
    for (const status of ['created', 'expired', 'canceled', 'refunded', 'action_required']) {
      expect(toApprovedPayment({ ...processed, status })).toBeNull();
    }
  });
});
