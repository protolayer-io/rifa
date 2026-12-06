import { describe, expect, test } from 'vitest';
import { lastNumber, maxRevenueCents, sampleNumbers } from '../raffle-range';

describe('raffle-range', () => {
  test('número final', () => {
    expect(lastNumber(1, 100)).toBe(100);
    expect(lastNumber(100, 50)).toBe(149);
  });

  test('recaudación máxima', () => {
    expect(maxRevenueCents(150_000, 100)).toBe(15_000_000);
  });

  test('muestra los primeros números, un salto y el último', () => {
    expect(sampleNumbers(1, 100)).toEqual([1, 2, 3, 4, 5, null, 100]);
    expect(sampleNumbers(200, 3)).toEqual([200, 201, 202]);
    expect(sampleNumbers(1, 6)).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
