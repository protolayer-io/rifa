import type { Db } from './db';
import { arsToCents } from './money';
import { expireStaleOrders, getOrder, markOrderPaid, type Order } from './orders';

/** Pago aprobado tal como lo devuelve la API de Mercado Pago. */
export interface ApprovedPayment {
  id: string;
  externalReference: string | null;
  transactionAmount: number;
}

export type PaymentOutcome =
  | 'paid'
  | 'conflict'
  | 'not_approved'
  | 'no_reference'
  | 'order_not_found'
  | 'amount_mismatch'
  /** La orden ya estaba pagada con otro pago: el segundo hay que devolverlo. */
  | 'duplicate_payment';

export interface PaymentResult {
  outcome: PaymentOutcome;
  order: Order | null;
}

/** Aplica un pago aprobado a su orden si el monto coincide exactamente. */
export function applyApprovedPayment(
  db: Db,
  payment: ApprovedPayment,
  now: Date = new Date(),
): PaymentResult {
  if (!payment.externalReference) return { outcome: 'no_reference', order: null };
  const order = getOrder(db, payment.externalReference);
  if (!order) return { outcome: 'order_not_found', order: null };
  if (arsToCents(payment.transactionAmount) !== order.totalAmountCents) {
    return { outcome: 'amount_mismatch', order };
  }
  // Con la API de Orders hay dos cobros por compra (link y QR): si se pagan los
  // dos, el segundo no cambia la orden pero queda avisado para devolverlo.
  if (order.status === 'paid' && order.mpPaymentId && order.mpPaymentId !== payment.id) {
    console.error(
      `Pago duplicado: la orden ${order.id} ya estaba pagada (${order.mpPaymentId}); hay que devolver el pago ${payment.id}`,
    );
    return { outcome: 'duplicate_payment', order };
  }
  const updated = markOrderPaid(db, order.id, payment.id, now) ?? order;
  return { outcome: updated.status === 'conflict' ? 'conflict' : 'paid', order: updated };
}

/**
 * Procesa una notificación de pago. Los errores de la API se propagan a
 * propósito: el webhook responde 5xx y Mercado Pago reintenta.
 */
export async function processPaymentNotification(
  db: Db,
  paymentId: string,
  fetchPayment: (id: string) => Promise<ApprovedPayment | null>,
): Promise<PaymentResult> {
  const payment = await fetchPayment(paymentId);
  if (!payment) return { outcome: 'not_approved', order: null };
  return applyApprovedPayment(db, payment);
}

export interface ReconcileOptions {
  now?: Date;
  /** Cuánto hacia atrás se revisan órdenes vencidas sin pago. */
  windowMinutes: number;
  onError?: (orderId: string, error: unknown) => void;
}

/**
 * Busca en Mercado Pago pagos aprobados de órdenes que vencieron hace poco.
 * Recupera pagos cuyo webhook se perdió y el comprador ya cerró la página.
 */
export async function reconcileRecentlyExpired(
  db: Db,
  findPayment: (orderId: string) => Promise<ApprovedPayment | null>,
  options: ReconcileOptions,
): Promise<number> {
  const now = options.now ?? new Date();
  // Sin visitas nadie expira las órdenes: se hace acá para no saltearlas.
  expireStaleOrders(db, now);
  const since = new Date(now.getTime() - options.windowMinutes * 60_000).toISOString();
  const candidates = db
    .prepare(
      `SELECT id FROM orders
       WHERE status = 'expired' AND mp_payment_id IS NULL AND expires_at >= ?
         AND payment_kind = 'mercadopago'`,
    )
    .all(since) as { id: string }[];

  let recovered = 0;
  for (const { id } of candidates) {
    try {
      const payment = await findPayment(id);
      if (!payment) continue;
      const { outcome } = applyApprovedPayment(db, payment, now);
      if (outcome === 'paid' || outcome === 'conflict') recovered++;
    } catch (error) {
      options.onError?.(id, error);
    }
  }
  return recovered;
}
