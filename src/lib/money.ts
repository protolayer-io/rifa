/** El dinero se maneja siempre en centavos de ARS (enteros). */

export function arsToCents(ars: number): number {
  return Math.round(ars * 100);
}

export function centsToArs(cents: number): number {
  return cents / 100;
}

export function totalCents(unitPriceCents: number, quantity: number): number {
  if (!Number.isInteger(unitPriceCents) || unitPriceCents <= 0) {
    throw new Error('unitPriceCents debe ser un entero positivo');
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new Error('quantity debe ser un entero positivo');
  }
  return unitPriceCents * quantity;
}

export function formatArs(cents: number): string {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits: cents % 100 === 0 ? 0 : 2,
  }).format(cents / 100);
}
