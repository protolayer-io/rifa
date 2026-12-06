import { NextRequest } from 'next/server';
import { z } from 'zod';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import {
  createOrder,
  MANUAL_PAYMENT_ID,
  markOrderPaid,
  NumbersUnavailableError,
} from '@/lib/orders';
import { getCurrentRaffle } from '@/lib/raffle';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  name: z.string().trim().min(2, 'El nombre es muy corto').max(80),
  contact: z.string().trim().max(120).optional().default(''),
  // El rango real se valida en createOrder según startNumber/totalNumbers.
  numbers: z.array(z.number().int().min(0)).min(1),
});

/** Registra una venta manual (efectivo, transferencia): la orden nace pagada. */
export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail('Body inválido', 400);
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return fail(parsed.error.issues[0]?.message ?? 'Datos inválidos', 400);
  }

  const raffle = getCurrentRaffle();
  if (!raffle) return fail('Primero hay que configurar la rifa', 409);
  const db = getDb();
  try {
    const order = createOrder(db, {
      buyerName: parsed.data.name,
      buyerContact: parsed.data.contact,
      numbers: parsed.data.numbers,
      unitPriceCents: raffle.unitPriceCents,
      startNumber: raffle.startNumber,
      totalNumbers: raffle.totalNumbers,
      reservationMinutes: raffle.reservationMinutes,
    });
    const paid = markOrderPaid(db, order.id, MANUAL_PAYMENT_ID);
    return ok(paid, { status: 201 });
  } catch (error) {
    if (error instanceof NumbersUnavailableError) {
      return fail(`Estos números no están disponibles: ${error.numbers.join(', ')}`, 409);
    }
    return fail(error instanceof Error ? error.message : 'No se pudo registrar la venta', 400);
  }
}
