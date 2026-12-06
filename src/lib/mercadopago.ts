import { MercadoPagoConfig, Payment, Preference } from 'mercadopago';
import { getConfig } from './config';
import { getActiveAccessToken } from './mp-connection';
import { currentRaffleName } from './raffle';
import { centsToArs } from './money';
import type { ApprovedPayment } from './payments';
import {
  buildPreferenceBody,
  isPublicBaseUrl,
  paymentTitle,
  type RafflePaymentInput,
} from './preference';

export interface CreatedPreference {
  id: string;
  initPoint: string;
}

let cachedClient: { token: string; client: MercadoPagoConfig } | null = null;

/** Cliente con el token activo (se recrea si el token se renovó o cambió). */
export function getMpClient(): MercadoPagoConfig {
  const accessToken = getActiveAccessToken();
  if (!accessToken) {
    throw new Error('Mercado Pago no está conectado');
  }
  if (cachedClient?.token !== accessToken) {
    cachedClient = { token: accessToken, client: new MercadoPagoConfig({ accessToken }) };
  }
  return cachedClient.client;
}

/**
 * Crea (una sola vez) la sucursal y la caja que el QR interoperable necesita.
 * Se invoca automáticamente cuando Mercado Pago responde "Point of sale not
 * found", así no hace falta ningún setup manual.
 */
async function ensurePos(
  headers: Record<string, string>,
  collectorId: string,
): Promise<void> {
  const config = getConfig();
  const posExternalId = config.mpPosExternalId;
  const storeExternalId = `${posExternalId}STORE`;

  const found = await fetch(`${getConfig().mpApiBaseUrl}/pos?external_id=${posExternalId}`, {
    headers,
  });
  const foundJson = (await found.json().catch(() => ({}))) as {
    results?: { external_id?: string }[];
  };
  if (foundJson.results?.some((p) => p.external_id === posExternalId)) return;

  const storeRes = await fetch(`${getConfig().mpApiBaseUrl}/users/${collectorId}/stores`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: currentRaffleName(),
      external_id: storeExternalId,
      location: {
        street_name: 'Venta online',
        street_number: '1',
        // MP valida city_name contra su lista de localidades; "La Plata" es válida.
        city_name: 'La Plata',
        state_name: 'Buenos Aires',
        latitude: -34.9214,
        longitude: -57.9544,
        reference: 'Rifa online',
      },
    }),
  });
  const storeJson = (await storeRes.json().catch(() => ({}))) as { id?: number | string };
  let storeId = storeJson.id;
  if (!storeId) {
    // Puede existir de un intento anterior: la buscamos.
    const findStore = await fetch(
      `${getConfig().mpApiBaseUrl}/users/${collectorId}/stores/search?external_id=${storeExternalId}`,
      { headers },
    );
    const findJson = (await findStore.json().catch(() => ({}))) as {
      results?: { id?: number | string }[];
    };
    storeId = findJson.results?.[0]?.id;
  }
  if (!storeId) {
    throw new Error(
      `No se pudo crear la sucursal para el QR interoperable (${storeRes.status}): ${JSON.stringify(storeJson)}`,
    );
  }

  const posRes = await fetch(`${getConfig().mpApiBaseUrl}/pos`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name: `${currentRaffleName()} QR`,
      external_id: posExternalId,
      store_id: Number(storeId),
      fixed_amount: true,
      category: 621102,
    }),
  });
  const posJson = (await posRes.json().catch(() => ({}))) as { id?: number };
  if (!posJson.id) {
    throw new Error(
      `No se pudo crear la caja para el QR interoperable (${posRes.status}): ${JSON.stringify(posJson)}`,
    );
  }
}

/** Crea (si falta) la sucursal y la caja del QR de la cuenta de este token. */
export async function ensureQrPos(accessToken: string): Promise<void> {
  const headers = { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' };
  await ensurePos(headers, await getCollectorId(accessToken));
}

export type RafflePreferenceInput = RafflePaymentInput;

/**
 * Crea la preferencia de Checkout Pro cuya URL (`init_point`) se muestra
 * como código QR. `external_reference` = id de la orden local.
 */
export async function createRafflePreference(
  input: RafflePreferenceInput,
): Promise<CreatedPreference> {
  const config = getConfig();
  const result = await new Preference(getMpClient()).create({
    body: buildPreferenceBody(input, {
      raffleName: currentRaffleName(),
      appBaseUrl: config.appBaseUrl,
    }),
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

let cachedCollector: { token: string; id: string } | null = null;
declare global {
  // En globalThis: lo escribe la ruta de órdenes y lo lee /api/health, que en
  // el build de Next tienen cada una su copia de este módulo.
  var __rifaLastQrError: string | null | undefined;
}

/** Último error del QR interoperable (para diagnóstico vía /api/health). */
export function getLastQrError(): string | null {
  return globalThis.__rifaLastQrError ?? null;
}

/**
 * El collector del QR debe ser exactamente el dueño del access token
 * ("Collector ID and Caller ID must be the same"), así que se detecta
 * automáticamente vía /users/me en lugar de confiar en MP_USER_ID.
 */
async function getCollectorId(accessToken: string): Promise<string> {
  if (cachedCollector?.token === accessToken) return cachedCollector.id;
  const res = await fetch(`${getConfig().mpApiBaseUrl}/users/me`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  if (!res.ok) {
    throw new Error(`No se pudo obtener el user id de Mercado Pago (${res.status})`);
  }
  const json = (await res.json()) as { id?: number };
  if (!json.id) throw new Error('Mercado Pago no devolvió el id de usuario');
  cachedCollector = { token: accessToken, id: String(json.id) };
  return cachedCollector.id;
}

/**
 * Crea una orden "Instore" con QR dinámico (estándar EMVCo / QR interoperable
 * argentino). Requiere MP_USER_ID y una caja (POS) con MP_POS_EXTERNAL_ID —
 * ver `npm run setup:qr`. Devuelve null si no está configurado.
 */
export async function createDynamicQrOrder(
  input: RafflePreferenceInput,
): Promise<DynamicQr | null> {
  try {
    const result = await createDynamicQrOrderInner(input);
    globalThis.__rifaLastQrError = null;
    return result;
  } catch (error) {
    globalThis.__rifaLastQrError = error instanceof Error ? error.message : String(error);
    throw error;
  }
}

async function createDynamicQrOrderInner(
  input: RafflePreferenceInput,
): Promise<DynamicQr | null> {
  const config = getConfig();
  const accessToken = getActiveAccessToken();
  if (!accessToken) return null;
  const collectorId = await getCollectorId(accessToken);

  const amount = centsToArs(input.totalAmountCents);
  const title = paymentTitle(currentRaffleName(), input.numbers);

  const url = `${getConfig().mpApiBaseUrl}/instore/orders/qr/seller/collectors/${collectorId}/pos/${config.mpPosExternalId}/qrs`;
  const headers = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
  };
  const requestQr = () =>
    fetch(url, {
      method: 'POST',
      headers,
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
        notification_url: isPublicBaseUrl(config.appBaseUrl)
          ? `${config.appBaseUrl}/api/webhooks/mercadopago`
          : undefined,
      }),
    });

  let res = await requestQr();
  if (res.status === 404) {
    // La caja todavía no existe en la cuenta: se crea sola y se reintenta.
    await ensurePos(headers, collectorId);
    res = await requestQr();
  }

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
