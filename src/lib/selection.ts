/**
 * Reducer puro de selección de números, con semántica de explorador de
 * archivos: click reemplaza, Shift+click selecciona rango desde el ancla,
 * Ctrl/Cmd+click alterna individualmente. En táctil cada tap alterna.
 */

export interface SelectionState {
  selected: number[];
  anchor: number | null;
}

export interface ClickModifiers {
  shift?: boolean;
  ctrl?: boolean;
  touch?: boolean;
}

export const EMPTY_SELECTION: SelectionState = { selected: [], anchor: null };

function sortedUnique(numbers: number[]): number[] {
  return [...new Set(numbers)].sort((a, b) => a - b);
}

function toggle(selected: number[], n: number): number[] {
  return selected.includes(n)
    ? selected.filter((x) => x !== n)
    : sortedUnique([...selected, n]);
}

export function applyClick(
  state: SelectionState,
  n: number,
  modifiers: ClickModifiers,
  isSelectable: (n: number) => boolean,
): SelectionState {
  if (!isSelectable(n) && !state.selected.includes(n)) return state;

  const { shift, ctrl, touch } = modifiers;

  if (touch || ctrl) {
    const selected = toggle(state.selected, n);
    return { selected, anchor: selected.includes(n) ? n : state.anchor };
  }

  if (shift && state.anchor !== null) {
    const [from, to] = state.anchor <= n ? [state.anchor, n] : [n, state.anchor];
    const range: number[] = [];
    for (let i = from; i <= to; i++) {
      if (isSelectable(i) || state.selected.includes(i)) range.push(i);
    }
    return { selected: sortedUnique(range), anchor: state.anchor };
  }

  // Click simple: reemplaza la selección; si era el único seleccionado, lo quita.
  if (state.selected.length === 1 && state.selected[0] === n) {
    return { selected: [], anchor: null };
  }
  return { selected: [n], anchor: n };
}

export function removeNumber(state: SelectionState, n: number): SelectionState {
  const selected = state.selected.filter((x) => x !== n);
  return { selected, anchor: state.anchor === n ? null : state.anchor };
}

/** Quita de la selección números que dejaron de estar disponibles. */
export function pruneUnavailable(
  state: SelectionState,
  isSelectable: (n: number) => boolean,
): SelectionState {
  const selected = state.selected.filter(isSelectable);
  if (selected.length === state.selected.length) return state;
  return {
    selected,
    anchor: state.anchor !== null && selected.includes(state.anchor) ? state.anchor : null,
  };
}
