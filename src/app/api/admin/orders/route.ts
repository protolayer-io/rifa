import { fail, isAdminAuthorized, ok } from '@/lib/api';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { getGridState, listOrders } from '@/lib/orders';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  if (!isAdminAuthorized(request)) return fail('No autorizado', 401);

  const config = getConfig();
  const db = getDb();
  const orders = listOrders(db);
  const grid = getGridState(db);

  const revenueCents = orders
    .filter((o) => o.status === 'paid')
    .reduce((sum, o) => sum + o.totalAmountCents, 0);

  return ok({
    stats: {
      totalNumbers: config.totalNumbers,
      sold: grid.sold.length,
      reserved: grid.reserved.length,
      available: config.totalNumbers - grid.sold.length - grid.reserved.length,
      revenueCents,
    },
    orders,
  });
}
