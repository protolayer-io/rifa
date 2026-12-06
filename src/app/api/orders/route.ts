import { NextRequest } from 'next/server';
import { z } from 'zod';
import { fail, ok } from '@/lib/api';
import { getClientIp } from '@/lib/client-ip';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { createDynamicQrOrder, createRafflePreference } from '@/lib/mercadopago';
import {
  attachPreference,
  createOrder,
  deleteOrder,
  NumbersUnavailableError,
  TooManyReservedError,
} from '@/lib/orders';
import { getDraw, isSalesClosedByDraw } from '@/lib/draw';
import { getPublishedRaffle } from '@/lib/raffle';
import { getTransferSettings, isTransferEnabled, orderCode, receiptWhatsappUrl } from '@/lib/transfers';
import { isRateLimited } from '@/lib/rate-limit';
import { isValidContact, normalizeContact } from '@/lib/validation';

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
  /** `transfer`: reserva larga para pagar por transferencia u otro medio. */
  payWith: z.enum(['mercadopago', 'transfer']).default('mercadopago'),
});

const ORDERS_PER_MINUTE = 5;
const TOO_MANY_REQUESTS = 'Demasiados intentos, esperá un minuto e intentá de nuevo';

let warnedMissingIp = false;

export async function POST(request: NextRequest) {
  const config = getConfig();
  const db = getDb();
  const raffle = getPublishedRaffle();
  if (!raffle) return fail('La rifa todavía no está abierta a la venta', 503);
  if (isSalesClosedByDraw(getDraw(db))) {
    return fail('Las ventas cerraron: ya es la hora del sorteo', 409);
  }

  const ip = getClientIp(request.headers, config.trustedProxyHops);
  if (!ip && !warnedMissingIp) {
    warnedMissingIp = true;
    console.warn(
      'POST /api/orders — no se pudo determinar la IP del cliente: revisá TRUSTED_PROXY_HOPS. ' +
        'Los límites se aplican solo por contacto.',
    );
  }
  if (ip && isRateLimited(`orders:ip:${ip}`, ORDERS_PER_MINUTE)) {
    return fail(TOO_MANY_REQUESTS, 429);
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
  if (isRateLimited(`orders:contact:${normalizeContact(parsed.data.contact)}`, ORDERS_PER_MINUTE)) {
    return fail(TOO_MANY_REQUESTS, 429);
  }
  // Evita que una sola orden acapare la rifa (reservation-exhaustion).
  if (parsed.data.numbers.length > raffle.maxNumbersPerOrder) {
    return fail(`Se pueden comprar hasta ${raffle.maxNumbersPerOrder} números por vez`, 400);
  }

  const isTransfer = parsed.data.payWith === 'transfer';
  const transfer = getTransferSettings(db);
  if (isTransfer && !isTransferEnabled(db)) {
    return fail('El pago por transferencia no está disponible', 409);
  }

  let order;
  try {
    order = createOrder(db, {
      buyerName: parsed.data.name,
      buyerContact: parsed.data.contact,
      numbers: parsed.data.numbers,
      unitPriceCents: raffle.unitPriceCents,
      startNumber: raffle.startNumber,
      totalNumbers: raffle.totalNumbers,
      reservationMinutes: isTransfer ? transfer.reservationHours * 60 : raffle.reservationMinutes,
      paymentKind: isTransfer ? 'transfer' : 'mercadopago',
      clientIp: ip,
      // Entre todas sus órdenes sin pagar, nadie retiene más que una compra máxima.
      maxReservedPerClient: raffle.maxNumbersPerOrder,
    });
  } catch (error) {
    if (error instanceof TooManyReservedError) {
      return fail(
        'Ya tenés números reservados esperando el pago. Pagalos o esperá a que venza la reserva para elegir otros.',
        429,
      );
    }
    if (error instanceof NumbersUnavailableError) {
      return fail(
        `Estos números ya no están disponibles: ${error.numbers.join(', ')}. Actualizá la grilla y elegí otros.`,
        409,
      );
    }
    return fail(error instanceof Error ? error.message : 'No se pudo crear la orden', 400);
  }

  if (isTransfer) {
    return ok(
      {
        orderId: order.id,
        orderCode: orderCode(order.id),
        payWith: 'transfer',
        receiptUrl: transfer.receiptWhatsapp
          ? receiptWhatsappUrl(transfer.receiptWhatsapp, order, raffle.raffleName)
          : null,
        totalAmountCents: order.totalAmountCents,
        numbers: order.numbers,
        expiresAt: order.expiresAt,
      },
      { status: 201 },
    );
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
