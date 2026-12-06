import { centsToArs } from './money';
import type { ApprovedPayment } from './payments';
import { isPublicBaseUrl, paymentTitle, type RafflePaymentInput } from './preference';

/**
 * API de Orders de Mercado Pago (reemplaza a Preferences y al QR Instore).
 * Referencias:
 * https://www.mercadopago.com.ar/developers/es/reference/online-payments/checkout-pro/create-order/post
 * https://www.mercadopago.com.ar/developers/es/docs/qr-code/payment-processing
 *
 * Se usa `fetch` (no el SDK) para respetar MP_API_BASE_URL: así los E2E
 * cobran contra la API simulada.
 */

export type FetchImpl = (url: string, init?: RequestInit) => Promise<Response>;

export interface MpConnection {
  apiBaseUrl: string;
  accessToken: string;
}

export class MpOrderError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = 'MpOrderError';
  }
}

/** Orden de Mercado Pago tal como la devuelve la API (solo lo que usamos). */
export interface MpOrder {
  id?: string;
  status?: string;
  status_detail?: string;
  external_reference?: string;
  total_paid_amount?: string;
  checkout_url?: string;
  type_response?: { qr_data?: string };
  transactions?: { payments?: { id?: string; status?: string }[] };
}

const MP_ORDER_ID = /^[A-Za-z0-9_-]{1,64}$/;

const amount = (cents: number) => centsToArs(cents).toFixed(2);

/**
 * Duración ISO 8601 hasta el vencimiento de la reserva, en minutos enteros
 * hacia abajo: el cobro nunca vence después que la reserva local.
 */
export function expirationDuration(expiresAtIso: string, now: Date = new Date()): string {
  const minutes = Math.floor((new Date(expiresAtIso).getTime() - now.getTime()) / 60_000);
  return `PT${Math.max(1, minutes)}M`;
}

function items(input: RafflePaymentInput, raffleName: string) {
  const title = paymentTitle(raffleName, input.numbers).slice(0, 150);
  return [{ title, unit_price: amount(input.totalAmountCents), quantity: 1, external_code: input.orderId.replace(/-/g, '') }];
}

/** Cobro de Checkout Pro: el link "Tocá acá para pagar" (y el QR de respaldo). */
export function buildOnlineOrderBody(
  input: RafflePaymentInput,
  config: { raffleName: string; appBaseUrl?: string },
  now: Date = new Date(),
) {
  const baseUrl = config.appBaseUrl ?? 'http://localhost:3000';
  const returnUrl = `${baseUrl}/?order=${input.orderId}`;
  return {
    type: 'online',
    // Checkout Pro solo admite "manual"; la captura es automática.
    processing_mode: 'manual',
    capture_mode: 'automatic_async',
    external_reference: input.orderId,
    total_amount: amount(input.totalAmountCents),
    expiration_time: expirationDuration(input.expiresAtIso, now),
    description: paymentTitle(config.raffleName, input.numbers).slice(0, 150),
    items: items(input, config.raffleName),
    config: {
      statement_descriptor: config.raffleName.slice(0, 22),
      // Sin medios offline: el pago se acredita o se rechaza en el momento.
      payment_method: { not_allowed_types: ['ticket', 'atm'] },
      online: {
        success_url: returnUrl,
        failure_url: returnUrl,
        pending_url: returnUrl,
        // Mercado Pago rechaza auto_return si la URL de vuelta no es pública.
        auto_return: isPublicBaseUrl(config.appBaseUrl) ? ('approved' as const) : undefined,
      },
    },
  };
}

/** QR dinámico (lo lee cualquier billetera) en la caja del organizador. */
export function buildQrOrderBody(
  input: RafflePaymentInput,
  config: { raffleName: string; posExternalId: string },
  now: Date = new Date(),
) {
  return {
    type: 'qr',
    external_reference: input.orderId,
    total_amount: amount(input.totalAmountCents),
    expiration_time: expirationDuration(input.expiresAtIso, now),
    description: paymentTitle(config.raffleName, input.numbers).slice(0, 150),
    config: { qr: { external_pos_id: config.posExternalId, mode: 'dynamic' } },
    transactions: { payments: [{ amount: amount(input.totalAmountCents) }] },
    items: items(input, config.raffleName).map((item) => ({ ...item, unit_measure: 'unit' })),
  };
}

const headers = (accessToken: string) => ({
  Authorization: `Bearer ${accessToken}`,
  'Content-Type': 'application/json',
});

async function errorFrom(res: Response, what: string): Promise<MpOrderError> {
  const json = (await res.json().catch(() => ({}))) as { errors?: { code?: string }[]; error?: string; message?: string };
  const code = json.errors?.map((e) => e.code).filter(Boolean).join(', ') || json.error || json.message || 'sin código';
  return new MpOrderError(`Mercado Pago rechazó ${what} (${res.status} ${code})`, res.status);
}

export async function createMpOrder(
  conn: MpConnection,
  body: object,
  idempotencyKey: string,
  fetchImpl: FetchImpl = fetch,
): Promise<MpOrder> {
  const res = await fetchImpl(`${conn.apiBaseUrl}/v1/orders`, {
    method: 'POST',
    headers: { ...headers(conn.accessToken), 'X-Idempotency-Key': idempotencyKey },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw await errorFrom(res, 'la orden');
  return (await res.json()) as MpOrder;
}

/** Consulta una orden (nunca se confía en el body del webhook). null si no existe. */
export async function getMpOrder(conn: MpConnection, id: string, fetchImpl: FetchImpl = fetch): Promise<MpOrder | null> {
  if (!MP_ORDER_ID.test(id)) throw new MpOrderError('Id de orden de Mercado Pago inválido', 400);
  const res = await fetchImpl(`${conn.apiBaseUrl}/v1/orders/${id}`, { headers: headers(conn.accessToken) });
  if (res.status === 404) return null;
  if (!res.ok) throw await errorFrom(res, 'la consulta de la orden');
  return (await res.json()) as MpOrder;
}

/** Una orden procesada (acreditada) como pago aprobado; si no, null. */
export function toApprovedPayment(order: MpOrder): ApprovedPayment | null {
  if (order.status !== 'processed' || !order.id) return null;
  // "processed" con otro detalle (por ejemplo, una devolución parcial) no es un pago completo.
  if (order.status_detail !== undefined && order.status_detail !== 'accredited') return null;
  return {
    id: order.transactions?.payments?.[0]?.id ?? order.id,
    externalReference: order.external_reference ?? null,
    transactionAmount: Number(order.total_paid_amount ?? 0),
  };
}
