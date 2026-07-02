import { NextRequest } from 'next/server';
import { z } from 'zod';
import { fail, ok } from '@/lib/api';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { createRafflePreference } from '@/lib/mercadopago';
import { arsToCents } from '@/lib/money';
import {
  attachPreference,
  createOrder,
  deleteOrder,
  NumbersUnavailableError,
} from '@/lib/orders';
import { isRateLimited } from '@/lib/rate-limit';
import { isValidContact } from '@/lib/validation';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({
  name: z.string().trim().min(2, 'El nombre es muy corto').max(80),
  contact: z
    .string()
    .trim()
    .min(5)
    .max(120)
    .refine(isValidContact, 'Ingresá un email o teléfono válido'),
  numbers: z.array(z.number().int().min(1)).min(1).max(100),
});

export async function POST(request: NextRequest) {
  const config = getConfig();
  const db = getDb();

  // Se toma el ÚLTIMO salto de x-forwarded-for: es el que agrega el proxy
  // propio y el cliente no puede falsificarlo (el primero sí).
  const forwarded = request.headers.get('x-forwarded-for');
  const ip = forwarded?.split(',').at(-1)?.trim() || 'local';
  if (isRateLimited(`orders:${ip}`, 5)) {
    return fail('Demasiados intentos, esperá un minuto e intentá de nuevo', 429);
  }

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
  // Evita que una sola orden acapare la rifa (reservation-exhaustion).
  if (parsed.data.numbers.length > config.maxNumbersPerOrder) {
    return fail(`Se pueden comprar hasta ${config.maxNumbersPerOrder} números por vez`, 400);
  }

  let order;
  try {
    order = createOrder(db, {
      buyerName: parsed.data.name,
      buyerContact: parsed.data.contact,
      numbers: parsed.data.numbers,
      unitPriceCents: arsToCents(config.pricePerNumberArs),
      totalNumbers: config.totalNumbers,
      reservationMinutes: config.reservationMinutes,
    });
  } catch (error) {
    if (error instanceof NumbersUnavailableError) {
      return fail(
        `Estos números ya no están disponibles: ${error.numbers.join(', ')}. Actualizá la grilla y elegí otros.`,
        409,
      );
    }
    return fail(error instanceof Error ? error.message : 'No se pudo crear la orden', 400);
  }

  try {
    const preference = await createRafflePreference({
      orderId: order.id,
      numbers: order.numbers,
      totalAmountCents: order.totalAmountCents,
      expiresAtIso: order.expiresAt!,
    });
    attachPreference(db, order.id, preference.id);
    return ok(
      {
        orderId: order.id,
        initPoint: preference.initPoint,
        totalAmountCents: order.totalAmountCents,
        numbers: order.numbers,
        expiresAt: order.expiresAt,
      },
      { status: 201 },
    );
  } catch (error) {
    // Sin preferencia no hay forma de pagar: liberamos los números.
    deleteOrder(db, order.id);
    console.error('POST /api/orders — Mercado Pago', error);
    return fail('No pudimos generar el pago con Mercado Pago. Intentá de nuevo en un momento.', 502);
  }
}
