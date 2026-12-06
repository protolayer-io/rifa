import { getConfig } from './config';
import type { Db } from './db';
import {
  createDynamicQrOrder,
  createRafflePreference,
  ensureQrPos,
  findApprovedPaymentByOrder,
} from './mercadopago';
import { getActiveAccessToken } from './mp-connection';
import {
  buildOnlineOrderBody,
  buildQrOrderBody,
  createMpOrder,
  getMpOrder,
  MpOrderError,
  toApprovedPayment,
  type MpConnection,
} from './mp-orders';
import { addMpOrderId, attachPreference, getOrder, type Order } from './orders';
import type { ApprovedPayment } from './payments';
import type { RafflePaymentInput } from './preference';
import { currentRaffleName } from './raffle';

/** Lo que necesita la ventana de pago: el link y, si se pudo, el QR interoperable. */
export interface Checkout {
  initPoint: string;
  qrData: string | null;
}

declare global {
  // Lo escribe la ruta de órdenes y lo lee /api/health (módulos separados en Next).
  var __rifaLastQrError: string | null | undefined;
}

function connection(): MpConnection {
  const accessToken = getActiveAccessToken();
  if (!accessToken) throw new Error('Mercado Pago no está conectado');
  return { apiBaseUrl: getConfig().mpApiBaseUrl, accessToken };
}

function paymentInput(order: Order): RafflePaymentInput {
  return {
    orderId: order.id,
    numbers: order.numbers,
    totalAmountCents: order.totalAmountCents,
    expiresAtIso: order.expiresAt!,
  };
}

/** QR con Orders; si la caja no existe todavía, la crea y reintenta una vez. */
async function createOrdersQr(db: Db, conn: MpConnection, input: RafflePaymentInput): Promise<string | null> {
  const body = buildQrOrderBody(input, { raffleName: currentRaffleName(), posExternalId: getConfig().mpPosExternalId });
  let qr;
  try {
    qr = await createMpOrder(conn, body, `${input.orderId}-qr`);
  } catch (error) {
    if (!(error instanceof MpOrderError) || error.status >= 500) throw error;
    await ensureQrPos(conn.accessToken);
    qr = await createMpOrder(conn, body, `${input.orderId}-qr-2`);
  }
  if (qr.id) addMpOrderId(db, input.orderId, qr.id);
  return qr.type_response?.qr_data ?? null;
}

async function createOrdersCheckout(db: Db, order: Order): Promise<Checkout> {
  const conn = connection();
  const input = paymentInput(order);
  const online = await createMpOrder(
    conn,
    buildOnlineOrderBody(input, { raffleName: currentRaffleName(), appBaseUrl: getConfig().appBaseUrl }),
    `${order.id}-online`,
  );
  if (!online.id || !online.checkout_url) throw new Error('Mercado Pago no devolvió el link de pago');
  addMpOrderId(db, order.id, online.id);

  let qrData: string | null = null;
  try {
    qrData = await createOrdersQr(db, conn, input);
    globalThis.__rifaLastQrError = null;
  } catch (error) {
    globalThis.__rifaLastQrError = error instanceof Error ? error.message : String(error);
    console.error('Cobro: el QR de Orders falló, se usa el QR con el link', error);
  }
  return { initPoint: online.checkout_url, qrData };
}

async function createLegacyCheckout(db: Db, order: Order): Promise<Checkout> {
  const input = paymentInput(order);
  const preference = await createRafflePreference(input);
  attachPreference(db, order.id, preference.id);
  // QR interoperable (EMVCo): si falla, el QR muestra el link de Checkout Pro.
  let qrData: string | null = null;
  try {
    qrData = (await createDynamicQrOrder(input))?.qrData ?? null;
  } catch (error) {
    console.error('Cobro: el QR dinámico falló, se usa el QR con el link', error);
  }
  return { initPoint: preference.initPoint, qrData };
}

/**
 * Crea el cobro de una orden local (compra o donación) con la API elegida en
 * MP_COBROS_API. Si no se puede crear el link, lanza el error: sin link no
 * hay forma de pagar.
 */
export function createCheckout(db: Db, order: Order): Promise<Checkout> {
  return getConfig().mpPaymentsApi === 'orders' ? createOrdersCheckout(db, order) : createLegacyCheckout(db, order);
}

/** Pago aprobado de una orden de Mercado Pago (webhook "order"). */
export async function fetchOrderPayment(mpOrderId: string): Promise<ApprovedPayment | null> {
  const order = await getMpOrder(connection(), mpOrderId);
  return order ? toApprovedPayment(order) : null;
}

/**
 * Busca un pago aprobado de una orden local (polling y reconciliación). Las
 * órdenes creadas con Orders se consultan por id; las de antes de la
 * migración, con la búsqueda de pagos de siempre.
 */
export async function findApprovedPayment(db: Db, orderId: string): Promise<ApprovedPayment | null> {
  const order = getOrder(db, orderId);
  if (!order) return null;
  if (order.mpOrderIds.length === 0) return findApprovedPaymentByOrder(orderId);
  for (const id of order.mpOrderIds) {
    const payment = await fetchOrderPayment(id);
    if (payment) return payment;
  }
  return null;
}
