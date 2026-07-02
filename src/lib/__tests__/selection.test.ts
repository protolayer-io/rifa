import { describe, expect, test } from 'vitest';
import {
  applyClick,
  EMPTY_SELECTION,
  pruneUnavailable,
  removeNumber,
  type SelectionState,
} from '../selection';

const allSelectable = () => true;
const state = (selected: number[], anchor: number | null): SelectionState => ({
  selected,
  anchor,
});

describe('applyClick — click simple', () => {
  test('selecciona solo el número clickeado, reemplazando la selección previa', () => {
    // Arrange
    const previous = state([3, 4, 5], 3);

    // Act
    const next = applyClick(previous, 8, {}, allSelectable);

    // Assert
    expect(next.selected).toEqual([8]);
    expect(next.anchor).toBe(8);
  });

  test('deselecciona cuando se clickea el único número seleccionado', () => {
    const next = applyClick(state([3], 3), 3, {}, allSelectable);
    expect(next.selected).toEqual([]);
    expect(next.anchor).toBeNull();
  });

  test('ignora clicks en números no disponibles', () => {
    const isSelectable = (n: number) => n !== 5;
    const next = applyClick(state([3], 3), 5, {}, isSelectable);
    expect(next).toEqual(state([3], 3));
  });
});

describe('applyClick — shift (rango, ejemplo del cliente: 3 luego shift+8)', () => {
  test('selecciona el rango completo desde el ancla', () => {
    const afterFirst = applyClick(EMPTY_SELECTION, 3, {}, allSelectable);
    const next = applyClick(afterFirst, 8, { shift: true }, allSelectable);
    expect(next.selected).toEqual([3, 4, 5, 6, 7, 8]);
  });

  test('funciona con rango invertido (ancla mayor que el destino)', () => {
    const next = applyClick(state([8], 8), 3, { shift: true }, allSelectable);
    expect(next.selected).toEqual([3, 4, 5, 6, 7, 8]);
  });

  test('saltea números vendidos o reservados dentro del rango', () => {
    const isSelectable = (n: number) => n !== 5 && n !== 6;
    const next = applyClick(state([3], 3), 8, { shift: true }, isSelectable);
    expect(next.selected).toEqual([3, 4, 7, 8]);
  });

  test('sin ancla se comporta como click simple', () => {
    const next = applyClick(EMPTY_SELECTION, 8, { shift: true }, allSelectable);
    expect(next.selected).toEqual([8]);
  });
});

describe('applyClick — ctrl (ejemplo del cliente: 3 seleccionado, ctrl+8 → 3 y 8)', () => {
  test('agrega el número sin tocar el resto', () => {
    const next = applyClick(state([3], 3), 8, { ctrl: true }, allSelectable);
    expect(next.selected).toEqual([3, 8]);
    expect(next.anchor).toBe(8);
  });

  test('quita un número ya seleccionado sin tocar el resto', () => {
    const next = applyClick(state([3, 8], 8), 3, { ctrl: true }, allSelectable);
    expect(next.selected).toEqual([8]);
  });
});

describe('applyClick — táctil', () => {
  test('cada tap alterna la selección (sin modificadores)', () => {
    const first = applyClick(EMPTY_SELECTION, 3, { touch: true }, allSelectable);
    const second = applyClick(first, 8, { touch: true }, allSelectable);
    expect(second.selected).toEqual([3, 8]);
    const third = applyClick(second, 3, { touch: true }, allSelectable);
    expect(third.selected).toEqual([8]);
  });
});

describe('helpers', () => {
  test('removeNumber quita el número y limpia el ancla si coincide', () => {
    const next = removeNumber(state([3, 8], 8), 8);
    expect(next).toEqual(state([3], null));
  });

  test('pruneUnavailable elimina números que dejaron de estar disponibles', () => {
    const next = pruneUnavailable(state([3, 5, 8], 5), (n) => n !== 5);
    expect(next.selected).toEqual([3, 8]);
    expect(next.anchor).toBeNull();
  });

  test('pruneUnavailable devuelve el mismo estado si no hay cambios', () => {
    const previous = state([3, 8], 3);
    expect(pruneUnavailable(previous, allSelectable)).toBe(previous);
  });
});
