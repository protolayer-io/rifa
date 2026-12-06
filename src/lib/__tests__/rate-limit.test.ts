import { beforeEach, describe, expect, test, vi } from 'vitest';
import { bucketCount, isRateLimited, resetRateLimits } from '../rate-limit';

beforeEach(() => {
  resetRateLimits();
});

describe('isRateLimited', () => {
  test('permite hasta el máximo de requests dentro de la ventana', () => {
    const now = 1_000_000;
    expect(isRateLimited('ip-1', 3, 60_000, now)).toBe(false);
    expect(isRateLimited('ip-1', 3, 60_000, now + 1)).toBe(false);
    expect(isRateLimited('ip-1', 3, 60_000, now + 2)).toBe(false);
    expect(isRateLimited('ip-1', 3, 60_000, now + 3)).toBe(true);
  });

  test('libera el cupo cuando expira la ventana', () => {
    const now = 1_000_000;
    isRateLimited('ip-1', 1, 60_000, now);
    expect(isRateLimited('ip-1', 1, 60_000, now + 61_000)).toBe(false);
  });

  test('las claves son independientes', () => {
    const now = 1_000_000;
    isRateLimited('ip-1', 1, 60_000, now);
    expect(isRateLimited('ip-2', 1, 60_000, now)).toBe(false);
  });
});

describe('limpieza de memoria', () => {
  test('las claves vencidas se eliminan del mapa', () => {
    const now = 1_000_000;
    for (let i = 0; i < 50; i++) isRateLimited(`ip-${i}`, 5, 60_000, now);
    expect(bucketCount()).toBe(50);

    // Pasada la ventana, cualquier llamada barre las claves vencidas.
    isRateLimited('otra', 5, 60_000, now + 61_000);

    expect(bucketCount()).toBe(1);
  });

  test('no borra claves que siguen dentro de su ventana', () => {
    const now = 1_000_000;
    isRateLimited('larga', 5, 15 * 60_000, now);
    isRateLimited('otra', 5, 60_000, now + 61_000);
    expect(bucketCount()).toBe(2);
  });
});

describe('estado compartido', () => {
  test('las copias del módulo (una por ruta en el build de Next) comparten los contadores', async () => {
    for (let i = 0; i < 3; i++) isRateLimited('compartida', 3);

    vi.resetModules();
    const otherCopy = await import('../rate-limit');

    expect(otherCopy.isRateLimited('compartida', 3)).toBe(true);
  });
});
