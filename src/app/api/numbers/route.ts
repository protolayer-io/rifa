import { fail, ok } from '@/lib/api';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { arsToCents } from '@/lib/money';
import { getGridState } from '@/lib/orders';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const config = getConfig();
    const grid = getGridState(getDb());
    return ok({
      raffleName: config.raffleName,
      startNumber: config.startNumber,
      totalNumbers: config.totalNumbers,
      unitPriceCents: arsToCents(config.pricePerNumberArs),
      sold: grid.sold,
      reserved: grid.reserved,
    });
  } catch (error) {
    console.error('GET /api/numbers', error);
    return fail('No se pudo obtener el estado de la rifa', 500);
  }
}
