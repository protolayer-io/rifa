/** Último número de la rifa: el rango es [startNumber, lastNumber]. */
export function lastNumber(startNumber: number, totalNumbers: number): number {
  return startNumber + totalNumbers - 1;
}

/** Recaudación si se venden todos los números. */
export function maxRevenueCents(unitPriceCents: number, totalNumbers: number): number {
  return unitPriceCents * totalNumbers;
}

/**
 * Números de muestra para la vista previa: los primeros y el último
 * (`null` marca el salto: 1 2 3 4 5 … 100).
 */
export function sampleNumbers(startNumber: number, totalNumbers: number, head = 5): (number | null)[] {
  const last = lastNumber(startNumber, totalNumbers);
  if (totalNumbers <= head + 1) {
    return Array.from({ length: totalNumbers }, (_, i) => startNumber + i);
  }
  return [...Array.from({ length: head }, (_, i) => startNumber + i), null, last];
}
