import { NextRequest } from 'next/server';
import { z } from 'zod';
import { fail, ok } from '@/lib/api';
import { getClientIp } from '@/lib/client-ip';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { createDonation, DonationValidationError, getDonationSettings } from '@/lib/donations';
import { createDynamicQrOrder, createRafflePreference } from '@/lib/mercadopago';
import { attachPreference, deleteOrder } from '@/lib/orders';
import { getPublishedRaffle } from '@/lib/raffle';
import { isRateLimited } from '@/lib/rate-limit';

export const dynamic = 'force-dynamic';

const DONATIONS_PER_MINUTE = 5;

const bodySchema = z.object({
  name: z.string().max(80).optional().nullable(),
  contact: z.string().max(120).optional().nullable(),
  anonymous: z.boolean().optional(),
  amountArs: z.number(),
});

/** "Doná lo que quieras": mismo cobro que una compra (QR y link), sin números. */
export async function POST(request: NextRequest) {
  const db = getDb();
  const raffle = getPublishedRaffle();
  if (!raffle) return fail('La rifa todavía no está abierta', 503);
  if (!getDonationSettings(db).enabled) return fail('Las donaciones no están disponibles', 409);

  const ip = getClientIp(request.headers, getConfig().trustedProxyHops);
  if (ip && isRateLimited(`donations:ip:${ip}`, DONATIONS_PER_MINUTE)) {
    return fail('Demasiados intentos, esperá un minuto e intentá de nuevo', 429);
  }

  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail('Datos inválidos', 400);

  let order;
  try {
    order = createDonation(db, { ...parsed.data, reservationMinutes: raffle.reservationMinutes, clientIp: ip });
  } catch (error) {
    if (error instanceof DonationValidationError) return fail(error.message, 400);
    throw error;
  }

  try {
    const paymentInput = {
      orderId: order.id,
      numbers: [],
      totalAmountCents: order.totalAmountCents,
      expiresAtIso: order.expiresAt!,
    };
    const preference = await createRafflePreference(paymentInput);
    attachPreference(db, order.id, preference.id);
    let qrData: string | null = null;
    try {
      qrData = (await createDynamicQrOrder(paymentInput))?.qrData ?? null;
    } catch (error) {
      console.error('POST /api/donations — QR dinámico falló, se usa el QR con link', error);
    }
    return ok(
      {
        orderId: order.id,
        kind: 'donation',
        initPoint: preference.initPoint,
        qrData,
        totalAmountCents: order.totalAmountCents,
        numbers: [],
        expiresAt: order.expiresAt,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error('POST /api/donations — no se pudo crear el cobro', error);
    deleteOrder(db, order.id);
    return fail('No se pudo generar el pago con Mercado Pago. Probá de nuevo en un rato.', 502);
  }
}
