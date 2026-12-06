import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createDb, type Db } from '../db';
import { createOrder, expireStaleOrders, getGridState, getOrder } from '../orders';
import {
  applyApprovedPayment,
  processPaymentNotification,
  reconcileRecentlyExpired,
} from '../payments';

const BASE_INPUT = {
  buyerName: 'Ana',
  buyerContact: 'ana@example.com',
  unitPriceCents: 150000,
  startNumber: 1,
  totalNumbers: 100,
  reservationMinutes: 15,
};

let db: Db;

beforeEach(() => {
  db = createDb(':memory:');
});

describe('applyApprovedPayment', () => {
  test('marca pagada la orden cuando el monto coincide', () => {
    const order = createOrder(db, { ...BASE_INPUT, numbers: [5] });

    const result = applyApprovedPayment(db, {
      id: 'pay-1',
      externalReference: order.id,
      transactionAmount: 1500,
    });

    expect(result.outcome).toBe('paid');
    expect(getOrder(db, order.id)?.status).toBe('paid');
  });

  test('no marca la orden si el monto no coincide', () => {
    const order = createOrder(db, { ...BASE_INPUT, numbers: [5] });

    const result = applyApprovedPayment(db, {
      id: 'pay-1',
      externalReference: order.id,
      transactionAmount: 1,
    });

    expect(result.outcome).toBe('amount_mismatch');
    expect(getOrder(db, order.id)?.status).toBe('pending');
  });

  test('ignora pagos sin external_reference o de órdenes inexistentes', () => {
    expect(
      applyApprovedPayment(db, { id: 'p', externalReference: null, transactionAmount: 1 }).outcome,
    ).toBe('no_reference');
    expect(
      applyApprovedPayment(db, { id: 'p', externalReference: 'nope', transactionAmount: 1 })
        .outcome,
    ).toBe('order_not_found');
  });
});

describe('processPaymentNotification', () => {
  test('consulta el pago y lo aplica', async () => {
    const order = createOrder(db, { ...BASE_INPUT, numbers: [7] });
    const fetchPayment = vi.fn().mockResolvedValue({
      id: 'pay-7',
      externalReference: order.id,
      transactionAmount: 1500,
    });

    const result = await processPaymentNotification(db, 'pay-7', fetchPayment);

    expect(fetchPayment).toHaveBeenCalledWith('pay-7');
    expect(result.outcome).toBe('paid');
  });

  test('devuelve not_approved si el pago no está aprobado', async () => {
    const result = await processPaymentNotification(db, 'pay-x', async () => null);
    expect(result.outcome).toBe('not_approved');
  });

  test('propaga los errores de la API para que el webhook responda 5xx', async () => {
    const fetchPayment = vi.fn().mockRejectedValue(new Error('MP caído'));
    await expect(processPaymentNotification(db, 'pay-1', fetchPayment)).rejects.toThrow(
      'MP caído',
    );
  });
});

describe('pago duplicado', () => {
  test('un segundo pago distinto sobre una orden ya pagada se informa (hay que devolverlo)', () => {
    const order = createOrder(db, { ...BASE_INPUT, numbers: [11] });
    applyApprovedPayment(db, { id: 'pay-link', externalReference: order.id, transactionAmount: 1500 });

    const second = applyApprovedPayment(db, { id: 'pay-qr', externalReference: order.id, transactionAmount: 1500 });

    expect(second.outcome).toBe('duplicate_payment');
    expect(getOrder(db, order.id)?.mpPaymentId).toBe('pay-link');
    expect(applyApprovedPayment(db, { id: 'pay-link', externalReference: order.id, transactionAmount: 1500 }).outcome).toBe('paid');
  });
});

describe('reconcileRecentlyExpired', () => {
  test('recupera el pago de una orden vencida hace poco', async () => {
    const now = new Date();
    const order = createOrder(db, {
      ...BASE_INPUT,
      numbers: [9],
      now: new Date(now.getTime() - 20 * 60_000),
    });
    expireStaleOrders(db, now);
    const findPayment = vi.fn().mockResolvedValue({
      id: 'pay-9',
      externalReference: order.id,
      transactionAmount: 1500,
    });

    const recovered = await reconcileRecentlyExpired(db, findPayment, { now, windowMinutes: 60 });

    expect(findPayment).toHaveBeenCalledWith(order.id);
    expect(recovered).toBe(1);
    expect(getOrder(db, order.id)?.status).toBe('paid');
    expect(getGridState(db, now).sold).toEqual([9]);
  });

  test('no consulta a Mercado Pago por las reservas por transferencia vencidas', async () => {
    const now = new Date();
    createOrder(db, {
      ...BASE_INPUT,
      numbers: [8],
      paymentKind: 'transfer',
      now: new Date(now.getTime() - 20 * 60_000),
    });
    const findPayment = vi.fn().mockResolvedValue(null);

    await reconcileRecentlyExpired(db, findPayment, { now, windowMinutes: 60 });

    expect(findPayment).not.toHaveBeenCalled();
  });

  test('expira y revisa órdenes pendientes vencidas aunque nadie haya visitado el sitio', async () => {
    const now = new Date();
    const order = createOrder(db, {
      ...BASE_INPUT,
      numbers: [9],
      now: new Date(now.getTime() - 20 * 60_000),
    });
    const findPayment = vi.fn().mockResolvedValue(null);

    await reconcileRecentlyExpired(db, findPayment, { now, windowMinutes: 60 });

    expect(findPayment).toHaveBeenCalledWith(order.id);
    expect(getOrder(db, order.id)?.status).toBe('expired');
  });

  test('no consulta órdenes vencidas fuera de la ventana', async () => {
    const now = new Date();
    createOrder(db, {
      ...BASE_INPUT,
      numbers: [9],
      now: new Date(now.getTime() - 3 * 60 * 60_000),
    });
    expireStaleOrders(db, now);
    const findPayment = vi.fn();

    await reconcileRecentlyExpired(db, findPayment, { now, windowMinutes: 60 });

    expect(findPayment).not.toHaveBeenCalled();
  });

  test('sigue con las demás órdenes si una consulta falla', async () => {
    const now = new Date();
    const past = new Date(now.getTime() - 20 * 60_000);
    const a = createOrder(db, { ...BASE_INPUT, numbers: [1], now: past });
    const b = createOrder(db, { ...BASE_INPUT, numbers: [2], now: past });
    expireStaleOrders(db, now);
    const findPayment = vi.fn(async (orderId: string) => {
      if (orderId === a.id) throw new Error('timeout');
      return { id: 'pay-b', externalReference: b.id, transactionAmount: 1500 };
    });

    const recovered = await reconcileRecentlyExpired(db, findPayment, {
      now,
      windowMinutes: 60,
      onError: () => {},
    });

    expect(recovered).toBe(1);
    expect(getOrder(db, b.id)?.status).toBe('paid');
  });
});
