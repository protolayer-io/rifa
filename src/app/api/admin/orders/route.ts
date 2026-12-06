import { computeAdminStats } from '@/lib/admin-stats';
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

  return ok({
    stats: computeAdminStats(orders, grid, config.totalNumbers),
    orders,
  });
}
