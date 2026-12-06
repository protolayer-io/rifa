import { NextRequest } from 'next/server';
import { z } from 'zod';
import { fail, ok } from '@/lib/api';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { createDynamicQrOrder, createRafflePreference } from '@/lib/mercadopago';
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
  // El rango real se valida en createOrder según startNumber/totalNumbers.
  // El tope real es MAX_NUMBERS_PER_ORDER (se valida abajo); 1000 es su máximo posible.
  numbers: z
    .array(z.number().int().min(0))
    .min(1, 'Elegí al menos un número')
    .max(1000, 'Demasiados números en una sola compra'),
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
      startNumber: config.startNumber,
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
    const paymentInput = {
      orderId: order.id,
      numbers: order.numbers,
      totalAmountCents: order.totalAmountCents,
      expiresAtIso: order.expiresAt!,
    };
    const preference = await createRafflePreference(paymentInput);
    attachPreference(db, order.id, preference.id);

    // QR interoperable (EMVCo): lo escanean la app de MP y las de los bancos.
    // Si falla o no está configurado, el QR muestra el link de Checkout Pro.
    let qrData: string | null = null;
    try {
      qrData = (await createDynamicQrOrder(paymentInput))?.qrData ?? null;
    } catch (error) {
      console.error('POST /api/orders — QR dinámico falló, se usa el QR con link', error);
    }

    return ok(
      {
        orderId: order.id,
        initPoint: preference.initPoint,
        qrData,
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
