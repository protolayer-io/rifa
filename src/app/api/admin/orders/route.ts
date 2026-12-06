import { computeAdminStats } from '@/lib/admin-stats';
import { ok, requireAdmin } from '@/lib/api';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { getGridState, listOrders } from '@/lib/orders';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  const config = getConfig();
  const db = getDb();
  const orders = listOrders(db);
  const grid = getGridState(db);

  return ok({
    stats: computeAdminStats(orders, grid, config.totalNumbers),
    orders,
  });
}
