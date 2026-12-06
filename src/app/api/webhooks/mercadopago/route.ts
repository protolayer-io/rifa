import { NextRequest, NextResponse } from 'next/server';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { fetchOrderPayment } from '@/lib/checkout';
import { fetchPayment } from '@/lib/mercadopago';
import { MpOrderError } from '@/lib/mp-orders';
import { processPaymentNotification } from '@/lib/payments';
import { isValidWebhookSignature } from '@/lib/webhook-signature';

export const dynamic = 'force-dynamic';

/**
 * Webhook de Mercado Pago. Nunca se confía en el body: el pago siempre se
 * re-consulta a la API con el access token. Responde 200 en los casos
 * definitivos y 500 ante fallos transitorios (API de MP, base de datos) para
 * que Mercado Pago reintente la notificación.
 */
export async function POST(request: NextRequest) {
  const config = getConfig();
  const query = request.nextUrl.searchParams;
  const dataId = query.get('data.id') ?? query.get('id');

  if (config.mpWebhookSecret) {
    const valid = isValidWebhookSignature({
      xSignature: request.headers.get('x-signature'),
      xRequestId: request.headers.get('x-request-id'),
      dataId,
      secret: config.mpWebhookSecret,
    });
    if (!valid) return NextResponse.json({ ok: false }, { status: 401 });
  }

  let body: { type?: string; topic?: string; data?: { id?: string } } = {};
  try {
    body = await request.json();
  } catch {
    // MP a veces manda body vacío en notificaciones legacy; seguimos con la query.
  }

  const type = body.type ?? query.get('type') ?? body.topic ?? query.get('topic');
  const paymentId = body.data?.id ?? dataId;

  // "payment": cobros de antes de la migración (Preferences y QR Instore).
  // "order": cobros con la API de Orders (data.id es el id de la orden).
  if ((type !== 'payment' && type !== 'order') || !paymentId) {
    return NextResponse.json({ ok: true });
  }

  try {
    const fetcher = type === 'order' ? fetchOrderPayment : fetchPayment;
    const result = await processPaymentNotification(getDb(), String(paymentId), fetcher);
    if (result.outcome === 'amount_mismatch') {
      console.error(
        `Webhook: el monto del pago ${paymentId} no coincide con la orden ${result.order?.id}`,
      );
    }
  } catch (error) {
    // Un id inválido no se arregla reintentando: se responde 200 para cortar.
    if (error instanceof MpOrderError && error.status === 400) return NextResponse.json({ ok: true });
    console.error('POST /api/webhooks/mercadopago', error);
    return NextResponse.json({ ok: false }, { status: 500 });
  }

  return NextResponse.json({ ok: true });
}
