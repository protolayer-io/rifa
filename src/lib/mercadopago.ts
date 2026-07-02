import { MercadoPagoConfig, Payment, Preference } from 'mercadopago';
import { getConfig } from './config';
import { centsToArs } from './money';

export interface CreatedPreference {
  id: string;
  initPoint: string;
}

export interface ApprovedPayment {
  id: string;
  externalReference: string | null;
  transactionAmount: number;
}

let cachedClient: MercadoPagoConfig | null = null;

export function getMpClient(): MercadoPagoConfig {
  if (cachedClient) return cachedClient;
  const { mpAccessToken } = getConfig();
  if (!mpAccessToken) {
    throw new Error('MP_ACCESS_TOKEN no está configurado en el .env');
  }
  cachedClient = new MercadoPagoConfig({ accessToken: mpAccessToken });
  return cachedClient;
}

export interface RafflePreferenceInput {
  orderId: string;
  numbers: number[];
  totalAmountCents: number;
  expiresAtIso: string;
}

/**
 * Crea la preferencia de Checkout Pro cuya URL (`init_point`) se muestra
 * como código QR. `external_reference` = id de la orden local.
 */
export async function createRafflePreference(
  input: RafflePreferenceInput,
): Promise<CreatedPreference> {
  const config = getConfig();
  const client = getMpClient();

  const title =
    input.numbers.length === 1
      ? `${config.raffleName} — número ${input.numbers[0]}`
      : `${config.raffleName} — números ${input.numbers.join(', ')}`;

  const backUrl = config.appBaseUrl ?? 'http://localhost:3000';

  const result = await new Preference(client).create({
    body: {
      items: [
        {
          id: input.orderId,
          title,
          quantity: 1,
          unit_price: centsToArs(input.totalAmountCents),
          currency_id: 'ARS',
        },
      ],
      external_reference: input.orderId,
      notification_url: config.appBaseUrl
        ? `${config.appBaseUrl}/api/webhooks/mercadopago`
        : undefined,
      expires: true,
      expiration_date_to: input.expiresAtIso,
      back_urls: {
        success: `${backUrl}/?order=${input.orderId}`,
        pending: `${backUrl}/?order=${input.orderId}`,
        failure: `${backUrl}/?order=${input.orderId}`,
      },
      statement_descriptor: config.raffleName.slice(0, 22),
    },
  });

  if (!result.id || !result.init_point) {
    throw new Error('Mercado Pago no devolvió una preferencia válida');
  }
  return { id: result.id, initPoint: result.init_point };
}

export interface DynamicQr {
  /** Trama EMVCo: la escanean nativamente la app de MP y las de los bancos. */
  qrData: string;
  inStoreOrderId: string;
}

let cachedCollectorId: string | null = null;

/**
 * El collector del QR debe ser exactamente el dueño del access token
 * ("Collector ID and Caller ID must be the same"), así que se detecta
 * automáticamente vía /users/me en lugar de confiar en MP_USER_ID.
 */
async function getCollectorId(accessToken: string): Promise<string> {
  if (cachedCollectorId) return cachedCollectorId;
  const res = await fetch('https://api.mercadopago.com/users/me', {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`No se pudo obtener el user id de Mercado Pago (${res.status})`);
  }
  const json = (await res.json()) as { id?: number };
  if (!json.id) throw new Error('Mercado Pago no devolvió el id de usuario');
  cachedCollectorId = String(json.id);
  return cachedCollectorId;
}

/**
 * Crea una orden "Instore" con QR dinámico (estándar EMVCo / QR interoperable
 * argentino). Requiere MP_USER_ID y una caja (POS) con MP_POS_EXTERNAL_ID —
 * ver `npm run setup:qr`. Devuelve null si no está configurado.
 */
export async function createDynamicQrOrder(
  input: RafflePreferenceInput,
): Promise<DynamicQr | null> {
  const config = getConfig();
  if (!config.mpAccessToken) return null;
  const collectorId = await getCollectorId(config.mpAccessToken);

  const amount = centsToArs(input.totalAmountCents);
  const title =
    input.numbers.length === 1
      ? `${config.raffleName} — número ${input.numbers[0]}`
      : `${config.raffleName} — números ${input.numbers.join(', ')}`;

  const url = `https://api.mercadopago.com/instore/orders/qr/seller/collectors/${collectorId}/pos/${config.mpPosExternalId}/qrs`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${config.mpAccessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      external_reference: input.orderId,
      title: title.slice(0, 250),
      description: title.slice(0, 250),
      total_amount: amount,
      expiration_date: input.expiresAtIso,
      items: [
        {
          sku_number: input.orderId.replace(/-/g, ''),
          category: 'marketplace',
          title: title.slice(0, 250),
          description: title.slice(0, 250),
          unit_price: amount,
          quantity: 1,
          unit_measure: 'unit',
          total_amount: amount,
        },
      ],
      notification_url: config.appBaseUrl
        ? `${config.appBaseUrl}/api/webhooks/mercadopago`
        : undefined,
    }),
  });

  if (!res.ok) {
    throw new Error(`QR dinámico de Mercado Pago falló (${res.status}): ${await res.text()}`);
  }
  const json = (await res.json()) as { qr_data?: string; in_store_order_id?: string };
  if (!json.qr_data) {
    throw new Error('Mercado Pago no devolvió qr_data para el QR dinámico');
  }
  return { qrData: json.qr_data, inStoreOrderId: json.in_store_order_id ?? '' };
}

/** Consulta un pago por id (usado por el webhook; nunca se confía en el body). */
export async function fetchPayment(paymentId: string): Promise<ApprovedPayment | null> {
  const payment = await new Payment(getMpClient()).get({ id: paymentId });
  if (!payment.id || payment.status !== 'approved') return null;
  return {
    id: String(payment.id),
    externalReference: payment.external_reference ?? null,
    transactionAmount: payment.transaction_amount ?? 0,
  };
}

/** Busca un pago aprobado por external_reference (respaldo del polling). */
export async function findApprovedPaymentByOrder(
  orderId: string,
): Promise<ApprovedPayment | null> {
  const result = await new Payment(getMpClient()).search({
    options: { external_reference: orderId, sort: 'date_created', criteria: 'desc' },
  });
  const approved = result.results?.find((p) => p.status === 'approved');
  if (!approved?.id) return null;
  return {
    id: String(approved.id),
    externalReference: approved.external_reference ?? null,
    transactionAmount: approved.transaction_amount ?? 0,
  };
}
