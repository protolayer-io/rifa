import { beforeEach, describe, expect, test } from 'vitest';
import { createAdminUser } from '../auth';
import { createDb, type Db } from '../db';
import { markSetupCompleted, saveRaffleSettings, setPublished } from '../settings';
import { accountInputSchema, getSetupProgress, isValidSetupCode } from '../setup';

const RAFFLE = { raffleName: 'Rifa', pricePerNumberArs: 100, startNumber: 1, totalNumbers: 10 };

let db: Db;
beforeEach(() => {
  db = createDb(':memory:');
});

describe('getSetupProgress', () => {
  test('un sitio nuevo arranca en el paso 1', () => {
    expect(getSetupProgress(db, { hasMercadoPago: false })).toMatchObject({
      step: 1,
      hasAccount: false,
      isComplete: false,
    });
  });

  test('retoma en el paso siguiente al último completado', async () => {
    await createAdminUser(db, 'org@example.com', 'clave-segura-123');
    expect(getSetupProgress(db, { hasMercadoPago: false }).step).toBe(2);

    saveRaffleSettings(db, RAFFLE);
    expect(getSetupProgress(db, { hasMercadoPago: false }).step).toBe(3);
    expect(getSetupProgress(db, { hasMercadoPago: true }).step).toBe(4);
  });

  test('queda completo al publicar desde el asistente', async () => {
    await createAdminUser(db, 'org@example.com', 'clave-segura-123');
    saveRaffleSettings(db, RAFFLE);
    markSetupCompleted(db);
    setPublished(db, true);
    expect(getSetupProgress(db, { hasMercadoPago: true }).isComplete).toBe(true);
  });
});

describe('isValidSetupCode', () => {
  test('compara con el código configurado', () => {
    expect(isValidSetupCode('ABC-123-xyz', 'ABC-123-xyz')).toBe(true);
    expect(isValidSetupCode('abc-123-xyz', 'ABC-123-xyz')).toBe(false);
    expect(isValidSetupCode('ABC-123-xy', 'ABC-123-xyz')).toBe(false);
  });

  test('ignora espacios alrededor (copiar y pegar)', () => {
    expect(isValidSetupCode('  ABC-123-xyz \n', 'ABC-123-xyz')).toBe(true);
  });

  test('sin código configurado nada es válido', () => {
    expect(isValidSetupCode('', undefined)).toBe(false);
    expect(isValidSetupCode('cualquiera', undefined)).toBe(false);
  });
});

describe('accountInputSchema', () => {
  const VALID = {
    code: 'ABC-123',
    email: 'org@example.com',
    password: 'clave-segura-123',
    passwordConfirm: 'clave-segura-123',
  };

  test('acepta datos válidos', () => {
    expect(accountInputSchema.safeParse(VALID).success).toBe(true);
  });

  test.each([
    [{ email: 'no-es-email' }, /email/i],
    [{ password: 'corta', passwordConfirm: 'corta' }, /10 caracteres/],
    [{ passwordConfirm: 'otra-clave-123' }, /no coinciden/],
    [{ code: '' }, /código/i],
  ])('rechaza %o', (override, message) => {
    const parsed = accountInputSchema.safeParse({ ...VALID, ...override });
    expect(parsed.success).toBe(false);
    if (!parsed.success) expect(parsed.error.issues[0].message).toMatch(message);
  });
});
