import { describe, expect, test } from 'vitest';
import { decryptSecret, encryptSecret } from '../secret-box';

const KEY = 'una-clave-de-cifrado-larga-para-tests-123';

describe('encryptSecret / decryptSecret', () => {
  test('descifra lo que cifró, y el texto cifrado no contiene el secreto', () => {
    const box = encryptSecret('APP_USR-token-secreto', KEY);
    expect(box).toMatch(/^v1:/);
    expect(box).not.toContain('token-secreto');
    expect(decryptSecret(box, KEY)).toBe('APP_USR-token-secreto');
  });

  test('cada cifrado es distinto (IV aleatorio)', () => {
    expect(encryptSecret('x', KEY)).not.toBe(encryptSecret('x', KEY));
  });

  test('con otra clave no se puede descifrar', () => {
    const box = encryptSecret('secreto', KEY);
    expect(() => decryptSecret(box, 'otra-clave-de-cifrado-distinta-456789')).toThrow();
  });

  test('detecta un texto cifrado alterado', () => {
    const box = encryptSecret('secreto', KEY);
    const tampered = box.slice(0, -2) + (box.endsWith('A') ? 'BB' : 'AA');
    expect(() => decryptSecret(tampered, KEY)).toThrow();
  });
});
