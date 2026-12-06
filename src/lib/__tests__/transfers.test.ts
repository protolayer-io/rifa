import { describe, expect, test } from 'vitest';
import { createDb, type Db } from '../db';
import { createOrder, getGridState, getOrder, MANUAL_PAYMENT_ID } from '../orders';
import { addPaymentMethod } from '../payment-methods';
import {
  confirmTransferOrder,
  getTransferSettings,
  isTransferEnabled,
  receiptWhatsappUrl,
  saveTransferSettings,
  TransferError,
} from '../transfers';

const NOW = new Date('2026-12-06T15:00:00Z');
const HOUR = 3_600_000;

function transferOrder(db: Db, hours = 24, now = NOW) {
  return createOrder(db, {
    buyerName: 'Luis',
    buyerContact: '+58 414 1234567',
    numbers: [4, 5],
    unitPriceCents: 10000,
    startNumber: 1,
    totalNumbers: 100,
    reservationMinutes: hours * 60,
    paymentKind: 'transfer',
    now,
  });
}

describe('ajustes de transferencias', () => {
  test('por defecto: apagadas, 24 h, sin WhatsApp', () => {
    expect(getTransferSettings(createDb(':memory:'))).toEqual({ enabled: false, reservationHours: 24, receiptWhatsapp: null });
  });

  test('guarda y normaliza el WhatsApp a solo dígitos', () => {
    const db = createDb(':memory:');
    saveTransferSettings(db, { enabled: true, reservationHours: 48, receiptWhatsapp: '+54 9 11 5555-6666' });
    expect(getTransferSettings(db)).toEqual({ enabled: true, reservationHours: 48, receiptWhatsapp: '5491155556666' });
  });

  test.each([
    [{ enabled: true, reservationHours: 0 }, /entre 1 y 168/],
    [{ enabled: true, reservationHours: 200 }, /entre 1 y 168/],
    [{ enabled: true, reservationHours: 24, receiptWhatsapp: '123' }, /WhatsApp/],
  ])('valida %j', (input, message) => {
    expect(() => saveTransferSettings(createDb(':memory:'), input)).toThrow(message);
  });

  test('solo están activas si hay al menos un medio cargado', () => {
    const db = createDb(':memory:');
    saveTransferSettings(db, { enabled: true, reservationHours: 24 });
    expect(isTransferEnabled(db)).toBe(false);
    addPaymentMethod(db, { region: 'INT', kind: 'zelle', fields: { account: 'a@b.com' } });
    expect(isTransferEnabled(db)).toBe(true);
    saveTransferSettings(db, { enabled: false, reservationHours: 24 });
    expect(isTransferEnabled(db)).toBe(false);
  });
});

describe('reserva por transferencia', () => {
  test('la orden queda pendiente por las horas configuradas y marca el medio', () => {
    const db = createDb(':memory:');
    const order = transferOrder(db);
    expect(order).toMatchObject({ status: 'pending', paymentKind: 'transfer', expiresAt: new Date(NOW.getTime() + 24 * HOUR).toISOString() });
    expect(getGridState(db, NOW).reserved).toEqual([4, 5]);
  });

  test('confirmar la deja pagada como venta manual', () => {
    const db = createDb(':memory:');
    const order = transferOrder(db);
    const paid = confirmTransferOrder(db, order.id, new Date(NOW.getTime() + 2 * HOUR));
    expect(paid).toMatchObject({ status: 'paid', mpPaymentId: MANUAL_PAYMENT_ID });
    expect(getGridState(db, NOW).sold).toEqual([4, 5]);
  });

  test('no se puede confirmar una reserva vencida: los números ya se liberaron', () => {
    const db = createDb(':memory:');
    const order = transferOrder(db, 1);
    expect(() => confirmTransferOrder(db, order.id, new Date(NOW.getTime() + 2 * HOUR))).toThrow(/venció/);
    expect(getOrder(db, order.id)?.status).toBe('expired');
  });

  test('no confirma órdenes de Mercado Pago, ya pagadas o inexistentes', () => {
    const db = createDb(':memory:');
    const mp = createOrder(db, { buyerName: 'Ana', buyerContact: 'a@b.com', numbers: [1], unitPriceCents: 100, startNumber: 1, totalNumbers: 100, reservationMinutes: 15, now: NOW });
    expect(() => confirmTransferOrder(db, mp.id, NOW)).toThrow(TransferError);
    const order = transferOrder(db);
    confirmTransferOrder(db, order.id, NOW);
    expect(() => confirmTransferOrder(db, order.id, NOW)).toThrow(/ya está pagada/);
    expect(confirmTransferOrder(db, 'no-existe', NOW)).toBeNull();
  });
});

describe('receiptWhatsappUrl', () => {
  test('arma el mensaje con el código de orden, los números y el monto', () => {
    const url = receiptWhatsappUrl('5491155556666', { id: 'abcd1234-0000', numbers: [4, 5], totalAmountCents: 20000 }, 'Rifa del Comedor');
    expect(url.startsWith('https://wa.me/5491155556666?text=')).toBe(true);
    const text = new URL(url).searchParams.get('text');
    expect(text).toContain('Rifa del Comedor');
    expect(text).toContain('4, 5');
    expect(text).toContain('ABCD1234');
    expect(text).toMatch(/200/);
  });
});
