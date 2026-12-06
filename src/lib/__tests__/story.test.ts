import { describe, expect, test } from 'vitest';
import { createDb } from '../db';
import { getStory, hasStory, saveStory, StoryValidationError } from '../story';

describe('historia de la causa', () => {
  test('sin datos devuelve una historia vacía', () => {
    const db = createDb(':memory:');
    expect(getStory(db)).toEqual({
      beneficiaryName: null,
      beneficiaryAge: null,
      beneficiaryLocation: null,
      story: null,
      highlight: null,
    });
    expect(hasStory(getStory(db))).toBe(false);
  });

  test('guarda, recorta espacios y convierte vacíos en null', () => {
    const db = createDb(':memory:');
    saveStory(db, {
      beneficiaryName: '  Ana  ',
      beneficiaryAge: 67,
      beneficiaryLocation: '',
      story: 'Desde octubre...\n\n- Medicamentos',
      highlight: '  Cada aporte suma ',
    });
    expect(getStory(db)).toEqual({
      beneficiaryName: 'Ana',
      beneficiaryAge: 67,
      beneficiaryLocation: null,
      story: 'Desde octubre...\n\n- Medicamentos',
      highlight: 'Cada aporte suma',
    });
    expect(hasStory(getStory(db))).toBe(true);
  });

  test('vuelve a guardar reemplazando todo', () => {
    const db = createDb(':memory:');
    saveStory(db, { beneficiaryName: 'Ana', story: 'x' });
    saveStory(db, { story: 'Nueva' });
    expect(getStory(db)).toMatchObject({ beneficiaryName: null, story: 'Nueva' });
  });

  test.each([
    [{ beneficiaryAge: -1 }, /edad/],
    [{ beneficiaryAge: 200 }, /edad/],
    [{ beneficiaryAge: 3.5 }, /edad/],
    [{ story: 'x'.repeat(5001) }, /5000/],
    [{ highlight: 'x'.repeat(121) }, /120/],
    [{ beneficiaryName: 'x'.repeat(81) }, /80/],
  ])('valida %j', (input, message) => {
    const db = createDb(':memory:');
    expect(() => saveStory(db, input)).toThrow(StoryValidationError);
    expect(() => saveStory(db, input)).toThrow(message);
  });
});
