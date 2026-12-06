import { describe, expect, test } from 'vitest';
import { hashPassword, verifyPassword } from '../password';

describe('hashPassword / verifyPassword', () => {
  test('verifica la contraseña correcta y rechaza otra', async () => {
    const hash = await hashPassword('una clave bien larga');
    expect(hash).toMatch(/^scrypt\$/);
    expect(hash).not.toContain('una clave');
    expect(await verifyPassword('una clave bien larga', hash)).toBe(true);
    expect(await verifyPassword('otra clave cualquiera', hash)).toBe(false);
  });

  test('la misma contraseña genera hashes distintos (sal aleatoria)', async () => {
    expect(await hashPassword('misma-clave-123')).not.toBe(await hashPassword('misma-clave-123'));
  });

  test('un hash malformado no verifica', async () => {
    expect(await verifyPassword('x', 'basura')).toBe(false);
    expect(await verifyPassword('x', 'scrypt$1$2$3$$')).toBe(false);
  });
});
