import { describe, expect, test } from 'vitest';
import { isValidContact, isValidName, normalizeContact } from '../validation';

describe('isValidName', () => {
  test('acepta nombres normales', () => {
    expect(isValidName('Vero')).toBe(true);
    expect(isValidName('  María López ')).toBe(true);
  });

  test('rechaza nombres demasiado cortos o largos', () => {
    expect(isValidName('a')).toBe(false);
    expect(isValidName(' ')).toBe(false);
    expect(isValidName('x'.repeat(81))).toBe(false);
  });
});

describe('isValidContact', () => {
  test('acepta emails', () => {
    expect(isValidContact('vero@example.com')).toBe(true);
    expect(isValidContact('nombre.apellido@sub.dominio.ar')).toBe(true);
  });

  test('acepta teléfonos argentinos en varios formatos', () => {
    expect(isValidContact('+54 9 11 1234-5678')).toBe(true);
    expect(isValidContact('11 4567 8901')).toBe(true);
    expect(isValidContact('(011) 4567-8901')).toBe(true);
  });

  test('rechaza valores que no son ni email ni teléfono', () => {
    expect(isValidContact('hola')).toBe(false);
    expect(isValidContact('a@b')).toBe(false);
    expect(isValidContact('123')).toBe(false);
    expect(isValidContact('')).toBe(false);
  });

  test('rechaza "teléfonos" sin suficientes dígitos', () => {
    expect(isValidContact('------')).toBe(false);
    expect(isValidContact('(    )')).toBe(false);
    expect(isValidContact('(1)-(2)-(3)')).toBe(false);
  });
});

describe('normalizeContact', () => {
  test('emails en minúscula y sin espacios', () => {
    expect(normalizeContact('  Vero@Example.com ')).toBe('vero@example.com');
  });

  test('teléfonos: solo dígitos, así distintos formatos cuentan como el mismo', () => {
    expect(normalizeContact('+54 9 11 1234-5678')).toBe('5491112345678');
    expect(normalizeContact('(54) 9 11 1234 5678')).toBe('5491112345678');
  });
});

describe('normalizeContact', () => {
  test('emails en minúscula y sin espacios', () => {
    expect(normalizeContact('  Vero@Example.com ')).toBe('vero@example.com');
  });

  test('teléfonos: solo dígitos, así distintos formatos cuentan como el mismo', () => {
    expect(normalizeContact('+54 9 11 1234-5678')).toBe('5491112345678');
    expect(normalizeContact('(54) 9 11 1234 5678')).toBe('5491112345678');
  });
});
