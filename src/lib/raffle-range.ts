/** Último número de la rifa: el rango es [startNumber, lastNumber]. */
export function lastNumber(startNumber: number, totalNumbers: number): number {
  return startNumber + totalNumbers - 1;
}
