import { describe, expect, test } from 'vitest';
import { parseOrderIdParam } from '../order-id';

describe('parseOrderIdParam', () => {
  test('acepta un UUID', () => {
    const id = '6f1c9a52-1111-4222-8333-444455556666';
    expect(parseOrderIdParam(id)).toBe(id);
  });

  test('rechaza valores que no son UUID, arrays o ausentes', () => {
    expect(parseOrderIdParam('../admin')).toBeNull();
    expect(parseOrderIdParam(['a', 'b'])).toBeNull();
    expect(parseOrderIdParam(undefined)).toBeNull();
  });
});
