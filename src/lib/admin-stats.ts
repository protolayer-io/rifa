import type { GridState, Order } from './orders';

export interface AdminStats {
  totalNumbers: number;
  sold: number;
  reserved: number;
  available: number;
  /** Cobrado en órdenes pagadas. */
  revenueCents: number;
  /** Cobrado en órdenes en conflicto (pendiente de resolver o devolver). */
  conflictCents: number;
  /** Parte de lo cobrado que son donaciones (sin números). */
  donationsCents: number;
}

function sumByStatus(orders: Order[], status: Order['status']): number {
  return orders
    .filter((o) => o.status === status)
    .reduce((sum, o) => sum + o.totalAmountCents, 0);
}

export function computeAdminStats(
  orders: Order[],
  grid: GridState,
  totalNumbers: number,
): AdminStats {
  return {
    totalNumbers,
    sold: grid.sold.length,
    reserved: grid.reserved.length,
    available: totalNumbers - grid.sold.length - grid.reserved.length,
    revenueCents: sumByStatus(orders, 'paid'),
    conflictCents: sumByStatus(orders, 'conflict'),
    donationsCents: sumByStatus(orders.filter((o) => o.kind === 'donation'), 'paid'),
  };
}
