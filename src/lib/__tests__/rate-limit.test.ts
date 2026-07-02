import { beforeEach, describe, expect, test } from 'vitest';
import { isRateLimited, resetRateLimits } from '../rate-limit';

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
