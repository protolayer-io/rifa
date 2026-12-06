import { describe, expect, test } from 'vitest';
import { createDb, type Db } from '../db';
import {
  DrawValidationError,
  formatDrawDate,
  getDraw,
  getWinner,
  isDrawToday,
  isSalesClosedByDraw,
  localInputToIso,
  isoToLocalInput,
  saveDraw,
  setWinningNumber,
} from '../draw';
import { createOrder, markOrderPaid } from '../orders';
import { saveRaffleSettings } from '../settings';

const NOW = new Date('2026-12-06T15:00:00Z');

function raffleDb(): Db {
  const db = createDb(':memory:');
  saveRaffleSettings(db, { raffleName: 'Rifa', pricePerNumberArs: 100, startNumber: 1, totalNumbers: 100 });
  return db;
}

describe('hora de Argentina', () => {
  test('el datetime-local se interpreta en hora argentina (UTC-3)', () => {
    expect(localInputToIso('2026-12-24T21:00')).toBe('2026-12-25T00:00:00.000Z');
    expect(isoToLocalInput('2026-12-25T00:00:00.000Z')).toBe('2026-12-24T21:00');
  });

  test('rechaza fechas inválidas', () => {
    expect(() => localInputToIso('mañana')).toThrow(DrawValidationError);
    expect(() => localInputToIso('2026-13-40T99:00')).toThrow(DrawValidationError);
  });

  test('formatea la fecha en castellano y hora argentina', () => {
    expect(formatDrawDate('2026-12-25T00:00:00.000Z')).toMatch(/24 de diciembre de 2026.*21:00/);
  });
});

describe('saveDraw', () => {
  test('sin datos todo es null y la pausa automática viene activada', () => {
    expect(getDraw(createDb(':memory:'))).toEqual({
      prize: null,
      drawAt: null,
      drawMethod: null,
      autoPause: true,
      winningNumber: null,
    });
  });

  test('guarda premio, fecha y forma del sorteo, sin tocar el ganador', () => {
    const db = raffleDb();
    saveDraw(db, { prize: '  Una bici  ', drawAt: '2026-12-24T21:00', drawMethod: 'Lotería nocturna', autoPause: false });
    expect(getDraw(db)).toEqual({
      prize: 'Una bici',
      drawAt: '2026-12-25T00:00:00.000Z',
      drawMethod: 'Lotería nocturna',
      autoPause: false,
      winningNumber: null,
    });
  });

  test('valida largos', () => {
    expect(() => saveDraw(raffleDb(), { prize: 'x'.repeat(301) })).toThrow(/300/);
  });
});

describe('isSalesClosedByDraw', () => {
  const draw = { prize: null, drawMethod: null, winningNumber: null, drawAt: '2026-12-06T15:00:00.000Z', autoPause: true };
  test('cierra al llegar la hora del sorteo si la pausa automática está activa', () => {
    expect(isSalesClosedByDraw(draw, new Date('2026-12-06T14:59:59Z'))).toBe(false);
    expect(isSalesClosedByDraw(draw, NOW)).toBe(true);
    expect(isSalesClosedByDraw({ ...draw, autoPause: false }, NOW)).toBe(false);
    expect(isSalesClosedByDraw({ ...draw, drawAt: null }, NOW)).toBe(false);
  });

  test('con el ganador cargado, las ventas quedan cerradas', () => {
    expect(isSalesClosedByDraw({ ...draw, drawAt: null, winningNumber: 7 }, NOW)).toBe(true);
  });
});

describe('setWinningNumber', () => {
  test('guarda el número y devuelve quién lo compró', () => {
    const db = raffleDb();
    const order = createOrder(db, { buyerName: 'Juana', buyerContact: '1155556666', numbers: [37], unitPriceCents: 10000, startNumber: 1, totalNumbers: 100, reservationMinutes: 15 });
    markOrderPaid(db, order.id, 'p1');

    expect(setWinningNumber(db, 37)).toEqual({ number: 37, buyerName: 'Juana', buyerContact: '1155556666' });
    expect(getDraw(db).winningNumber).toBe(37);
  });

  test('fuera del rango o sin vender no se puede', () => {
    const db = raffleDb();
    expect(() => setWinningNumber(db, 101)).toThrow(/del 1 al 100/);
    expect(() => setWinningNumber(db, 5)).toThrow(/no está vendido/);
  });

  test('null borra el ganador', () => {
    const db = raffleDb();
    const order = createOrder(db, { buyerName: 'Juana', buyerContact: 'x@y.com', numbers: [1], unitPriceCents: 10000, startNumber: 1, totalNumbers: 100, reservationMinutes: 15 });
    markOrderPaid(db, order.id, 'p1');
    setWinningNumber(db, 1);
    expect(setWinningNumber(db, null)).toBeNull();
    expect(getDraw(db).winningNumber).toBeNull();
  });
});

describe('isDrawToday', () => {
  const base = { prize: null, drawMethod: null, autoPause: true, winningNumber: null };
  test('compara el día en hora argentina', () => {
    // 24/12 21:00 en Argentina = 25/12 00:00 UTC
    const draw = { ...base, drawAt: '2026-12-25T00:00:00.000Z' };
    expect(isDrawToday(draw, new Date('2026-12-24T12:00:00Z'))).toBe(true);
    expect(isDrawToday(draw, new Date('2026-12-25T12:00:00Z'))).toBe(false);
    expect(isDrawToday({ ...draw, winningNumber: 3 }, new Date('2026-12-24T12:00:00Z'))).toBe(false);
    expect(isDrawToday({ ...base, drawAt: null }, NOW)).toBe(false);
  });
});

describe('getWinner', () => {
  test('null sin ganador; con ganador, quién lo compró', () => {
    const db = raffleDb();
    expect(getWinner(db)).toBeNull();
    const order = createOrder(db, { buyerName: 'Juana', buyerContact: 'j@x.com', numbers: [9], unitPriceCents: 10000, startNumber: 1, totalNumbers: 100, reservationMinutes: 15 });
    markOrderPaid(db, order.id, 'p1');
    setWinningNumber(db, 9);
    expect(getWinner(db)).toEqual({ number: 9, buyerName: 'Juana', buyerContact: 'j@x.com' });
  });
});
