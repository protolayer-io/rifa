import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createDb, type Db } from '../db';
import { createOrder, markOrderPaid } from '../orders';
import {
  getRaffleSettings,
  lastNumber,
  parseRaffleSettingsInput,
  RangeConflictError,
  saveRaffleSettings,
  seedLegacySettings,
  setPublished,
} from '../settings';

const VALID = {
  raffleName: 'Rifa del Club',
  raffleDescription: 'Para el techo del comedor',
  pricePerNumberArs: 1500,
  startNumber: 1,
  totalNumbers: 100,
  reservationMinutes: 15,
  maxNumbersPerOrder: 20,
};

let db: Db;

beforeEach(() => {
  db = createDb(':memory:');
});

describe('lastNumber', () => {
  test('número final = inicial + cantidad - 1', () => {
    expect(lastNumber(1, 100)).toBe(100);
    expect(lastNumber(200, 100)).toBe(299);
    expect(lastNumber(0, 2)).toBe(1);
  });
});

describe('parseRaffleSettingsInput', () => {
  test('acepta datos válidos y aplica valores por defecto', () => {
    const { reservationMinutes, maxNumbersPerOrder, ...rest } = VALID;
    const parsed = parseRaffleSettingsInput(rest);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.reservationMinutes).toBe(15);
      expect(parsed.data.maxNumbersPerOrder).toBe(20);
    }
    void reservationMinutes;
    void maxNumbersPerOrder;
  });

  test('rechaza valores fuera de rango con mensajes en castellano', () => {
    const cases: [Partial<typeof VALID>, RegExp][] = [
      [{ raffleName: 'A' }, /nombre/i],
      [{ pricePerNumberArs: 0 }, /valor/i],
      [{ pricePerNumberArs: 10.555 }, /centavos/i],
      [{ totalNumbers: 1 }, /cantidad/i],
      [{ totalNumbers: 10_001 }, /cantidad/i],
      [{ startNumber: -1 }, /inicial/i],
      [{ reservationMinutes: 0 }, /reserva/i],
      [{ maxNumbersPerOrder: 0 }, /por compra/i],
    ];
    for (const [override, message] of cases) {
      const parsed = parseRaffleSettingsInput({ ...VALID, ...override });
      expect(parsed.success).toBe(false);
      if (!parsed.success) expect(parsed.error.issues[0].message).toMatch(message);
    }
  });

  test('una descripción vacía queda en null', () => {
    const parsed = parseRaffleSettingsInput({ ...VALID, raffleDescription: '   ' });
    expect(parsed.success && parsed.data.raffleDescription).toBeNull();
  });
});

describe('saveRaffleSettings / getRaffleSettings', () => {
  test('sin configuración devuelve null', () => {
    expect(getRaffleSettings(db)).toBeNull();
  });

  test('guarda y lee la configuración (precio en centavos, sin publicar)', () => {
    saveRaffleSettings(db, VALID);
    expect(getRaffleSettings(db)).toMatchObject({
      raffleName: 'Rifa del Club',
      raffleDescription: 'Para el techo del comedor',
      unitPriceCents: 150_000,
      startNumber: 1,
      totalNumbers: 100,
      lastNumber: 100,
      publishedAt: null,
    });
  });

  test('actualizar no despublica', () => {
    saveRaffleSettings(db, VALID);
    setPublished(db, true);
    saveRaffleSettings(db, { ...VALID, pricePerNumberArs: 2000 });
    expect(getRaffleSettings(db)?.publishedAt).not.toBeNull();
    expect(getRaffleSettings(db)?.unitPriceCents).toBe(200_000);
  });

  test('no deja achicar el rango si quedan afuera números vendidos o reservados', () => {
    saveRaffleSettings(db, VALID);
    const order = createOrder(db, {
      buyerName: 'Ana',
      buyerContact: 'ana@example.com',
      numbers: [95, 96],
      unitPriceCents: 150_000,
      startNumber: 1,
      totalNumbers: 100,
      reservationMinutes: 15,
    });
    markOrderPaid(db, order.id, 'pay-1');

    expect(() => saveRaffleSettings(db, { ...VALID, totalNumbers: 90 })).toThrow(
      RangeConflictError,
    );
    expect(() => saveRaffleSettings(db, { ...VALID, totalNumbers: 90 })).toThrow(/95, 96/);
    expect(() => saveRaffleSettings(db, { ...VALID, totalNumbers: 200 })).not.toThrow();
  });

  test('lanza un error de validación con datos inválidos', () => {
    expect(() => saveRaffleSettings(db, { ...VALID, totalNumbers: 1 })).toThrow(/cantidad/i);
  });
});

describe('caché de la configuración', () => {
  test('se comparte entre copias del módulo (Next empaqueta páginas y API por separado)', async () => {
    const { getCachedRaffleSettings } = await import('../settings');
    expect(getCachedRaffleSettings(db)).toBeNull();

    vi.resetModules();
    const otherCopy = await import('../settings');
    otherCopy.saveRaffleSettings(db, VALID);

    expect(getCachedRaffleSettings(db)?.raffleName).toBe('Rifa del Club');
  });
});

describe('setPublished', () => {
  test('publica y despublica', () => {
    saveRaffleSettings(db, VALID);
    setPublished(db, true, new Date('2026-12-06T10:00:00Z'));
    expect(getRaffleSettings(db)?.publishedAt).toBe('2026-12-06T10:00:00.000Z');
    setPublished(db, false);
    expect(getRaffleSettings(db)?.publishedAt).toBeNull();
  });
});

describe('seedLegacySettings', () => {
  const legacy = {
    raffleName: 'Rifa Vieja',
    pricePerNumberArs: 1000,
    startNumber: 1,
    totalNumbers: 100,
    reservationMinutes: 15,
    maxNumbersPerOrder: 20,
  };

  test('un deploy existente (configurado por variables) queda publicado con esos datos', () => {
    const seeded = seedLegacySettings(db, legacy, { MP_ACCESS_TOKEN: 'APP_USR-x' });
    expect(seeded).toBe(true);
    expect(getRaffleSettings(db)).toMatchObject({ raffleName: 'Rifa Vieja', totalNumbers: 100 });
    expect(getRaffleSettings(db)?.publishedAt).not.toBeNull();
  });

  test('un sitio nuevo (sin variables de la rifa ni de Mercado Pago) no se siembra', () => {
    expect(seedLegacySettings(db, legacy, {})).toBe(false);
    expect(getRaffleSettings(db)).toBeNull();
  });

  test('si ya hay configuración no la pisa', () => {
    saveRaffleSettings(db, VALID);
    expect(seedLegacySettings(db, legacy, { RAFFLE_NAME: 'x' })).toBe(false);
    expect(getRaffleSettings(db)?.raffleName).toBe('Rifa del Club');
  });
});
