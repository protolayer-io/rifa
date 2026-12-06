import { computeAdminStats } from '@/lib/admin-stats';
import { ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { getGridState, listOrders } from '@/lib/orders';
import { getCurrentRaffle } from '@/lib/raffle';

export const dynamic = 'force-dynamic';

export async function GET(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  const db = getDb();
  const totalNumbers = getCurrentRaffle()?.totalNumbers ?? 0;
  const orders = listOrders(db);
  const grid = getGridState(db);

  return ok({
    stats: computeAdminStats(orders, grid, totalNumbers),
    orders,
  });
}
