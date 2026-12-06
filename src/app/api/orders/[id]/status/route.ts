import { NextRequest } from 'next/server';
import { fail, ok } from '@/lib/api';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { findApprovedPaymentByOrder } from '@/lib/mercadopago';
import { expireStaleOrders, getOrder } from '@/lib/orders';
import { applyApprovedPayment } from '@/lib/payments';

export const dynamic = 'force-dynamic';

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const db = getDb();
  expireStaleOrders(db);

  let order = getOrder(db, id);
  if (!order) return fail('Orden no encontrada', 404);

  // Respaldo del webhook: si sigue pendiente (o expiró hace poco), consultamos
  // a Mercado Pago por external_reference.
  if (
    order.paymentKind === 'mercadopago' &&
    (order.status === 'pending' || order.status === 'expired') &&
    getConfig().mpAccessToken
  ) {
    try {
      const payment = await findApprovedPaymentByOrder(order.id);
      if (payment) {
        order = applyApprovedPayment(db, payment).order ?? order;
      }
    } catch (error) {
      console.error(`GET /api/orders/${id}/status — consulta a MP falló`, error);
    }
  }

  return ok({
    orderId: order.id,
    status: order.status,
    numbers: order.numbers,
    totalAmountCents: order.totalAmountCents,
    expiresAt: order.expiresAt,
  });
}
