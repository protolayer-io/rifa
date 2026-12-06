import { beforeEach, describe, expect, test } from 'vitest';
import { createDb, type Db } from '../db';
import {
  cancelOrder,
  createOrder,
  deleteOrder,
  expireStaleOrders,
  getGridState,
  getOrder,
  listOrders,
  MANUAL_PAYMENT_ID,
  markOrderPaid,
  NumbersUnavailableError,
  TooManyReservedError,
  attachPreference,
} from '../orders';
import { addMpOrderId } from '../orders';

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

describe('createOrder', () => {
  test('reserva números y calcula el total', () => {
    // Arrange & Act
    const order = createOrder(db, { ...BASE_INPUT, numbers: [3, 4, 5] });

    // Assert
    expect(order.status).toBe('pending');
    expect(order.numbers).toEqual([3, 4, 5]);
    expect(order.totalAmountCents).toBe(450000);
    expect(order.expiresAt).not.toBeNull();
    expect(getGridState(db).reserved).toEqual([3, 4, 5]);
  });

  test('rechaza números ya reservados por otra orden', () => {
    createOrder(db, { ...BASE_INPUT, numbers: [3, 4] });
    expect(() => createOrder(db, { ...BASE_INPUT, numbers: [4, 5] })).toThrow(
      NumbersUnavailableError,
    );
    // La transacción no debe dejar basura: el 5 sigue libre.
    expect(getGridState(db).reserved).toEqual([3, 4]);
  });

  test('rechaza números fuera de rango', () => {
    expect(() => createOrder(db, { ...BASE_INPUT, numbers: [0] })).toThrow(/fuera de rango/);
    expect(() => createOrder(db, { ...BASE_INPUT, numbers: [101] })).toThrow(/fuera de rango/);
  });

  test('acepta y rechaza según el rango cuando la rifa no empieza en 1', () => {
    const input = { ...BASE_INPUT, startNumber: 200, totalNumbers: 100 };
    // El rango válido es [200, 299].
    expect(() => createOrder(db, { ...input, numbers: [199] })).toThrow(/fuera de rango/);
    expect(() => createOrder(db, { ...input, numbers: [300] })).toThrow(/fuera de rango/);
    const order = createOrder(db, { ...input, numbers: [200, 299] });
    expect(order.numbers).toEqual([200, 299]);
  });

  test('rechaza una selección vacía', () => {
    expect(() => createOrder(db, { ...BASE_INPUT, numbers: [] })).toThrow(/al menos un número/);
  });

  test('deduplica números repetidos', () => {
    const order = createOrder(db, { ...BASE_INPUT, numbers: [7, 7, 7] });
    expect(order.numbers).toEqual([7]);
    expect(order.totalAmountCents).toBe(150000);
  });
});

describe('expiración de reservas', () => {
  test('libera los números de órdenes pendientes vencidas', () => {
    // Arrange: orden creada hace 20 minutos con reserva de 15.
    const past = new Date(Date.now() - 20 * 60_000);
    const order = createOrder(db, { ...BASE_INPUT, numbers: [1, 2], now: past });

    // Act
    const expired = expireStaleOrders(db);

    // Assert
    expect(expired).toBe(1);
    expect(getOrder(db, order.id)?.status).toBe('expired');
    expect(getGridState(db).reserved).toEqual([]);
  });

  test('no toca órdenes pagadas ni vigentes', () => {
    const past = new Date(Date.now() - 20 * 60_000);
    const paidOrder = createOrder(db, { ...BASE_INPUT, numbers: [1], now: past });
    markOrderPaid(db, paidOrder.id, 'pay-1', past);
    const active = createOrder(db, { ...BASE_INPUT, numbers: [2] });

    expireStaleOrders(db);

    expect(getOrder(db, paidOrder.id)?.status).toBe('paid');
    expect(getOrder(db, active.id)?.status).toBe('pending');
  });
});

describe('markOrderPaid', () => {
  test('marca la orden como pagada y el número pasa a vendido', () => {
    const order = createOrder(db, { ...BASE_INPUT, numbers: [10] });
    const paid = markOrderPaid(db, order.id, 'pay-123');
    expect(paid?.status).toBe('paid');
    expect(paid?.mpPaymentId).toBe('pay-123');
    expect(getGridState(db).sold).toEqual([10]);
  });

  test('es idempotente ante webhooks duplicados', () => {
    const order = createOrder(db, { ...BASE_INPUT, numbers: [10] });
    markOrderPaid(db, order.id, 'pay-123');
    const again = markOrderPaid(db, order.id, 'pay-999');
    expect(again?.mpPaymentId).toBe('pay-123');
  });

  test('re-reclama los números si la orden expiró pero siguen libres', () => {
    const past = new Date(Date.now() - 20 * 60_000);
    const order = createOrder(db, { ...BASE_INPUT, numbers: [10], now: past });
    expireStaleOrders(db);

    const paid = markOrderPaid(db, order.id, 'pay-123');

    expect(paid?.status).toBe('paid');
    expect(getGridState(db).sold).toEqual([10]);
  });

  test('marca conflict si un número expirado ya fue vendido a otro', () => {
    const past = new Date(Date.now() - 20 * 60_000);
    const first = createOrder(db, { ...BASE_INPUT, numbers: [10, 11], now: past });
    expireStaleOrders(db);
    const second = createOrder(db, { ...BASE_INPUT, numbers: [10] });
    markOrderPaid(db, second.id, 'pay-second');

    const late = markOrderPaid(db, first.id, 'pay-late');

    expect(late?.status).toBe('conflict');
    // El 10 sigue siendo de la segunda orden; el 11 quedó reclamado por la primera.
    expect(getGridState(db).sold.sort()).toEqual([10, 11]);
  });

  test('un webhook repetido no resucita una orden cancelada por el admin', () => {
    // Arrange: pago tardío → conflict → el admin cancela y devuelve la plata.
    const past = new Date(Date.now() - 20 * 60_000);
    const first = createOrder(db, { ...BASE_INPUT, numbers: [10, 11], now: past });
    expireStaleOrders(db);
    const second = createOrder(db, { ...BASE_INPUT, numbers: [10] });
    markOrderPaid(db, second.id, 'pay-second');
    markOrderPaid(db, first.id, 'pay-late');
    cancelOrder(db, first.id);

    // Act: Mercado Pago reenvía la notificación del mismo pago.
    const again = markOrderPaid(db, first.id, 'pay-late');

    // Assert
    expect(again?.status).toBe('cancelled');
    expect(getGridState(db).sold).toEqual([10]);
  });

  test('un pago nuevo sobre una orden cancelada queda en conflict sin tomar números', () => {
    const order = createOrder(db, { ...BASE_INPUT, numbers: [12] });
    cancelOrder(db, order.id);

    const late = markOrderPaid(db, order.id, 'pay-after-cancel');

    expect(late?.status).toBe('conflict');
    expect(late?.mpPaymentId).toBe('pay-after-cancel');
    expect(getGridState(db).sold).toEqual([]);
  });

  test('devuelve null para órdenes inexistentes', () => {
    expect(markOrderPaid(db, 'no-existe', 'pay-1')).toBeNull();
  });
});

describe('cancelOrder / deleteOrder / attachPreference', () => {
  test('cancelar libera los números', () => {
    const order = createOrder(db, { ...BASE_INPUT, numbers: [20, 21] });
    const cancelled = cancelOrder(db, order.id);
    expect(cancelled?.status).toBe('cancelled');
    expect(getGridState(db).reserved).toEqual([]);
  });

  test('no permite cancelar una orden pagada por Mercado Pago', () => {
    const order = createOrder(db, { ...BASE_INPUT, numbers: [20] });
    markOrderPaid(db, order.id, 'pay-1');
    expect(() => cancelOrder(db, order.id)).toThrow(/pagada/);
  });

  test('una venta manual del admin sí se puede cancelar y libera los números', () => {
    const order = createOrder(db, { ...BASE_INPUT, numbers: [40, 41] });
    markOrderPaid(db, order.id, MANUAL_PAYMENT_ID);
    expect(getGridState(db).sold).toEqual([40, 41]);

    const cancelled = cancelOrder(db, order.id);

    expect(cancelled?.status).toBe('cancelled');
    expect(getGridState(db).sold).toEqual([]);
  });

  test('deleteOrder elimina la orden y libera los números (rollback de MP)', () => {
    const order = createOrder(db, { ...BASE_INPUT, numbers: [30] });
    deleteOrder(db, order.id);
    expect(getOrder(db, order.id)).toBeNull();
    expect(getGridState(db).reserved).toEqual([]);
  });

  test('attachPreference guarda el id de la preferencia', () => {
    const order = createOrder(db, { ...BASE_INPUT, numbers: [30] });
    attachPreference(db, order.id, 'pref-123');
    expect(getOrder(db, order.id)?.mpPreferenceId).toBe('pref-123');
  });
});

describe('listOrders', () => {
  test('lista todas las órdenes, más recientes primero', () => {
    const older = createOrder(db, {
      ...BASE_INPUT,
      numbers: [1],
      now: new Date(Date.now() - 60_000),
    });
    const newer = createOrder(db, { ...BASE_INPUT, numbers: [2] });
    const list = listOrders(db);
    expect(list.map((o) => o.id)).toEqual([newer.id, older.id]);
  });
});

describe('límite de números reservados por comprador', () => {
  const LIMITED = { ...BASE_INPUT, maxReservedPerClient: 20 };

  test('una misma IP no puede reservar más que el límite entre varias órdenes', () => {
    createOrder(db, { ...LIMITED, clientIp: '1.2.3.4', numbers: range(1, 15) });

    expect(() =>
      createOrder(db, {
        ...LIMITED,
        clientIp: '1.2.3.4',
        buyerContact: 'otro@example.com',
        numbers: range(16, 25),
      }),
    ).toThrow(TooManyReservedError);
    expect(getGridState(db).reserved).toHaveLength(15);
  });

  test('el mismo contacto desde otra IP también cuenta (con otro formato)', () => {
    createOrder(db, {
      ...LIMITED,
      clientIp: '1.1.1.1',
      buyerContact: '+54 9 11 1234-5678',
      numbers: range(1, 15),
    });

    expect(() =>
      createOrder(db, {
        ...LIMITED,
        clientIp: '2.2.2.2',
        buyerContact: '5491112345678',
        numbers: range(16, 25),
      }),
    ).toThrow(TooManyReservedError);
  });

  test('al pagarse o vencer la reserva se libera el cupo', () => {
    const past = new Date(Date.now() - 20 * 60_000);
    createOrder(db, { ...LIMITED, clientIp: '1.2.3.4', numbers: range(1, 20), now: past });
    const paid = createOrder(db, {
      ...LIMITED,
      clientIp: '9.9.9.9',
      buyerContact: 'paga@example.com',
      numbers: range(21, 40),
    });
    markOrderPaid(db, paid.id, 'pay-1');

    // La primera venció; la segunda está pagada: ambos clientes pueden volver a reservar.
    expect(() =>
      createOrder(db, { ...LIMITED, clientIp: '1.2.3.4', numbers: range(41, 60) }),
    ).not.toThrow();
    expect(() =>
      createOrder(db, {
        ...LIMITED,
        clientIp: '9.9.9.9',
        buyerContact: 'paga@example.com',
        numbers: range(61, 80),
      }),
    ).not.toThrow();
  });

  test('sin límite configurado no se aplica (ventas manuales del admin)', () => {
    createOrder(db, { ...BASE_INPUT, numbers: range(1, 50) });
    expect(() => createOrder(db, { ...BASE_INPUT, numbers: range(51, 100) })).not.toThrow();
  });
});

function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

describe('ids de órdenes de Mercado Pago', () => {
  test('una orden nueva no tiene; se agregan sin repetir', () => {
    const db = createDb(':memory:');
    const order = createOrder(db, { buyerName: 'Ana', buyerContact: 'a@b.com', numbers: [1], unitPriceCents: 100, startNumber: 1, totalNumbers: 10, reservationMinutes: 15 });
    expect(order.mpOrderIds).toEqual([]);
    addMpOrderId(db, order.id, 'ORD01');
    addMpOrderId(db, order.id, 'ORD02');
    addMpOrderId(db, order.id, 'ORD01');
    expect(getOrder(db, order.id)?.mpOrderIds).toEqual(['ORD01', 'ORD02']);
  });
});
