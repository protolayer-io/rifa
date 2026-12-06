import { describe, expect, test } from 'vitest';
import { parseNumbersInput } from '../parse-numbers';

describe('parseNumbersInput', () => {
  test('acepta números sueltos y rangos, ordenados y sin repetidos', () => {
    expect(parseNumbersInput('3, 15, 20-23 3')).toEqual({
      numbers: [3, 15, 20, 21, 22, 23],
      invalid: [],
    });
  });

  test('acepta rangos invertidos', () => {
    expect(parseNumbersInput('5-3').numbers).toEqual([3, 4, 5]);
  });

  test('informa los tokens que no entiende en lugar de descartarlos', () => {
    expect(parseNumbersInput('1O, 12, abc')).toEqual({ numbers: [12], invalid: ['1O', 'abc'] });
  });

  test('marca como inválidos los rangos demasiado grandes', () => {
    expect(parseNumbersInput('1-5000')).toEqual({ numbers: [], invalid: ['1-5000'] });
  });

  test('entrada vacía', () => {
    expect(parseNumbersInput('  ')).toEqual({ numbers: [], invalid: [] });
  });
});
