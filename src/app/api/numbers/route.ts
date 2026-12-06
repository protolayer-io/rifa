import { fail, ok } from '@/lib/api';
import { getDb } from '@/lib/db';
import { getGridState } from '@/lib/orders';
import { getPublishedRaffle } from '@/lib/raffle';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const raffle = getPublishedRaffle();
    if (!raffle) return fail('La rifa todavía no está abierta a la venta', 503);
    const grid = getGridState(getDb());
    return ok({
      raffleName: raffle.raffleName,
      startNumber: raffle.startNumber,
      totalNumbers: raffle.totalNumbers,
      unitPriceCents: raffle.unitPriceCents,
      sold: grid.sold,
      reserved: grid.reserved,
    });
  } catch (error) {
    console.error('GET /api/numbers', error);
    return fail('No se pudo obtener el estado de la rifa', 500);
  }
}
