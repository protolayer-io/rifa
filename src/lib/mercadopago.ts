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
