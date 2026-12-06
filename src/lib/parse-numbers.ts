/** Rango máximo aceptado en un solo token "desde-hasta". */
const MAX_RANGE_SIZE = 1000;

export interface ParsedNumbers {
  numbers: number[];
  /** Tokens que no son un número ni un rango válido. */
  invalid: string[];
}

/** Parsea "3, 15, 20-25" → [3, 15, 20, 21, 22, 23, 24, 25]. */
export function parseNumbersInput(input: string): ParsedNumbers {
  const numbers = new Set<number>();
  const invalid: string[] = [];
  for (const part of input.split(/[,\s]+/).filter(Boolean)) {
    const range = part.match(/^(\d+)-(\d+)$/);
    if (range) {
      const [from, to] = [Number(range[1]), Number(range[2])].sort((a, b) => a - b);
      if (to - from + 1 > MAX_RANGE_SIZE) {
        invalid.push(part);
        continue;
      }
      for (let i = from; i <= to; i++) numbers.add(i);
    } else if (/^\d+$/.test(part)) {
      numbers.add(Number(part));
    } else {
      invalid.push(part);
    }
  }
  return { numbers: [...numbers].sort((a, b) => a - b), invalid };
}
