import { NextRequest, NextResponse } from 'next/server';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { fetchPayment } from '@/lib/mercadopago';
import { arsToCents } from '@/lib/money';
import { getOrder, markOrderPaid } from '@/lib/orders';
import { isValidWebhookSignature } from '@/lib/webhook-signature';

export const dynamic = 'force-dynamic';

/**
 * Webhook de Mercado Pago. Nunca se confía en el body: el pago siempre se
 * re-consulta a la API con el access token. Responde 200 rápido siempre que
 * la firma sea válida, para que MP no reintente de más.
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

  if (type !== 'payment' || !paymentId) {
    return NextResponse.json({ ok: true });
  }

  try {
    const payment = await fetchPayment(String(paymentId));
    if (payment?.externalReference) {
      const db = getDb();
      const order = getOrder(db, payment.externalReference);
      if (order && arsToCents(payment.transactionAmount) === order.totalAmountCents) {
        markOrderPaid(db, order.id, payment.id);
      } else if (order) {
        console.error(
          `Webhook: monto del pago ${payment.id} (${payment.transactionAmount}) no coincide con la orden ${order.id}`,
        );
      }
    }
  } catch (error) {
    console.error('POST /api/webhooks/mercadopago', error);
  }

  return NextResponse.json({ ok: true });
}
