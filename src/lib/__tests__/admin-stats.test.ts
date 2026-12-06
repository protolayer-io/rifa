import { describe, expect, test } from 'vitest';
import { computeAdminStats } from '../admin-stats';
import type { Order } from '../orders';

function order(status: Order['status'], totalAmountCents: number): Order {
  return {
    id: `${status}-${totalAmountCents}`,
    buyerName: 'Ana',
    buyerContact: 'ana@example.com',
    status,
    kind: 'numbers',
    paymentKind: 'mercadopago',
    unitPriceCents: totalAmountCents,
    totalAmountCents,
    numbers: [1],
    mpPreferenceId: null,
    mpPaymentId: null,
    mpOrderIds: [],
    createdAt: new Date().toISOString(),
    expiresAt: null,
    paidAt: null,
  };
}

describe('computeAdminStats', () => {
  test('separa lo recaudado de lo cobrado en conflicto', () => {
    const stats = computeAdminStats(
      [order('paid', 1000), order('paid', 500), order('conflict', 700), order('pending', 300)],
      { sold: [1, 2, 3], reserved: [4] },
      10,
    );

    expect(stats).toEqual({
      totalNumbers: 10,
      sold: 3,
      reserved: 1,
      available: 6,
      revenueCents: 1500,
      conflictCents: 700,
      donationsCents: 0,
    });
  });
});
