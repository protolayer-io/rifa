import { describe, expect, test } from 'vitest';
import { createDb, type Db } from '../db';
import { createDonation } from '../donations';
import { getGoal, getRaisedCents, goalProgress, GoalValidationError, saveGoal } from '../goal';
import { cancelOrder, createOrder, expireStaleOrders, MANUAL_PAYMENT_ID, markOrderPaid } from '../orders';

const NOW = new Date('2026-12-06T15:00:00Z');

function sale(db: Db, numbers: number[], now = NOW) {
  return createOrder(db, { buyerName: 'Ana', buyerContact: 'a@b.com', numbers, unitPriceCents: 100000, startNumber: 1, totalNumbers: 100, reservationMinutes: 15, now });
}

describe('meta de recaudación', () => {
  test('sin meta por defecto; se muestra el monto', () => {
    expect(getGoal(createDb(':memory:'))).toEqual({ goalCents: null, showAmount: true });
  });

  test('guarda la meta en pesos y si se muestra el monto; vacío la borra', () => {
    const db = createDb(':memory:');
    expect(saveGoal(db, { goalArs: 500000, showAmount: false })).toEqual({ goalCents: 50000000, showAmount: false });
    expect(saveGoal(db, { goalArs: null, showAmount: true })).toEqual({ goalCents: null, showAmount: true });
  });

  test.each([[0], [-5], [10.5], [2_000_000_000]])('valida la meta %s', (goalArs) => {
    expect(() => saveGoal(createDb(':memory:'), { goalArs, showAmount: true })).toThrow(GoalValidationError);
  });
});

describe('getRaisedCents', () => {
  test('suma pagadas por Mercado Pago, manuales y donaciones; no pendientes, vencidas, canceladas ni en conflicto', () => {
    const db = createDb(':memory:');
    markOrderPaid(db, sale(db, [1]).id, 'mp-1'); // 1000
    markOrderPaid(db, sale(db, [2, 3]).id, MANUAL_PAYMENT_ID); // 2000
    const donation = createDonation(db, { name: 'Marta', amountArs: 500, reservationMinutes: 15, now: NOW });
    markOrderPaid(db, donation.id, 'mp-don'); // 500
    sale(db, [4]); // pendiente
    sale(db, [5], new Date(NOW.getTime() - 3_600_000)); // vence
    expireStaleOrders(db, NOW);
    cancelOrder(db, sale(db, [6]).id); // cancelada
    const conflicted = sale(db, [7]);
    cancelOrder(db, conflicted.id);
    markOrderPaid(db, conflicted.id, 'mp-tarde'); // pago sobre cancelada → conflicto

    expect(getRaisedCents(db)).toBe(350000);
  });
});

describe('goalProgress', () => {
  test('porcentaje redondeado hacia abajo, tope 100, y si se llegó', () => {
    expect(goalProgress(33_333, 100_000)).toEqual({ percent: 33, isReached: false });
    expect(goalProgress(100_000, 100_000)).toEqual({ percent: 100, isReached: true });
    expect(goalProgress(250_000, 100_000)).toEqual({ percent: 100, isReached: true });
  });
});
