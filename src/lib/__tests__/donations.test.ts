import { describe, expect, test } from 'vitest';
import { computeAdminStats } from '../admin-stats';
import { createDb } from '../db';
import {
  createDonation,
  DonationValidationError,
  getDonationSettings,
  MAX_DONATION_ARS,
  MIN_DONATION_ARS,
  saveDonationSettings,
} from '../donations';
import { createOrder, getGridState, listOrders, markOrderPaid } from '../orders';
import { applyApprovedPayment } from '../payments';

const NOW = new Date('2026-12-06T15:00:00Z');

describe('ajustes de donaciones', () => {
  test('vienen activadas y se pueden desactivar', () => {
    const db = createDb(':memory:');
    expect(getDonationSettings(db)).toEqual({ enabled: true });
    saveDonationSettings(db, { enabled: false });
    expect(getDonationSettings(db)).toEqual({ enabled: false });
  });
});

describe('createDonation', () => {
  test('crea una orden de tipo donación sin números', () => {
    const db = createDb(':memory:');
    const order = createDonation(db, { name: 'Marta', contact: 'marta@example.com', amountArs: 5000, reservationMinutes: 15, now: NOW });
    expect(order).toMatchObject({ kind: 'donation', status: 'pending', numbers: [], totalAmountCents: 500000, buyerName: 'Marta' });
    expect(getGridState(db, NOW)).toEqual({ sold: [], reserved: [] });
  });

  test('anónima: no guarda el nombre; el contacto es opcional', () => {
    const db = createDb(':memory:');
    const order = createDonation(db, { name: 'Marta', anonymous: true, amountArs: 2000, reservationMinutes: 15, now: NOW });
    expect(order).toMatchObject({ buyerName: 'Anónimo', buyerContact: '' });
  });

  test.each([
    [MIN_DONATION_ARS - 1, /mínimo/],
    [MAX_DONATION_ARS + 1, /máximo/],
    [1500.5, /entero/],
  ])('valida el monto %s', (amountArs, message) => {
    const db = createDb(':memory:');
    expect(() => createDonation(db, { name: 'x', amountArs, reservationMinutes: 15 })).toThrow(DonationValidationError);
    expect(() => createDonation(db, { name: 'x', amountArs, reservationMinutes: 15 })).toThrow(message);
  });

  test('sin nombre ni "anónima" pide el nombre; contacto inválido se rechaza', () => {
    const db = createDb(':memory:');
    expect(() => createDonation(db, { name: ' ', amountArs: 2000, reservationMinutes: 15 })).toThrow(/nombre/);
    expect(() => createDonation(db, { name: 'Ana', contact: 'xx', amountArs: 2000, reservationMinutes: 15 })).toThrow(/email o teléfono/);
  });

  test('el pago aprobado por webhook la deja pagada y suma aparte en el panel', () => {
    const db = createDb(':memory:');
    const donation = createDonation(db, { name: 'Marta', amountArs: 5000, reservationMinutes: 15 });
    const sale = createOrder(db, { buyerName: 'Ana', buyerContact: 'a@b.com', numbers: [1], unitPriceCents: 100000, startNumber: 1, totalNumbers: 10, reservationMinutes: 15 });
    markOrderPaid(db, sale.id, 'p-sale');

    const { outcome } = applyApprovedPayment(db, { id: 'p-don', externalReference: donation.id, transactionAmount: 5000 });

    expect(outcome).toBe('paid');
    const stats = computeAdminStats(listOrders(db), getGridState(db), 10);
    expect(stats).toMatchObject({ sold: 1, revenueCents: 600000, donationsCents: 500000 });
  });
});
