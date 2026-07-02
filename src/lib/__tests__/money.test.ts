import { describe, expect, test } from 'vitest';
import { arsToCents, centsToArs, formatArs, totalCents } from '../money';

describe('money', () => {
  test('arsToCents redondea correctamente decimales', () => {
    expect(arsToCents(1500)).toBe(150000);
    expect(arsToCents(1500.5)).toBe(150050);
    expect(arsToCents(0.1 + 0.2)).toBe(30);
  });

  test('centsToArs es la inversa de arsToCents', () => {
    expect(centsToArs(arsToCents(1234.56))).toBe(1234.56);
  });

  test('totalCents multiplica precio unitario por cantidad', () => {
    expect(totalCents(150000, 6)).toBe(900000);
  });

  test('totalCents rechaza cantidades inválidas', () => {
    expect(() => totalCents(150000, 0)).toThrow();
    expect(() => totalCents(150000, 1.5)).toThrow();
    expect(() => totalCents(-1, 2)).toThrow();
  });

  test('formatArs formatea en pesos argentinos', () => {
    const formatted = formatArs(150000);
    expect(formatted).toContain('1.500');
    expect(formatted).toContain('$');
  });
});
