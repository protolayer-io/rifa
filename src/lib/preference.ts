import type { PreferenceRequest } from 'mercadopago/dist/clients/preference/commonTypes';
import { centsToArs } from './money';

export interface RafflePaymentInput {
  orderId: string;
  numbers: number[];
  totalAmountCents: number;
  expiresAtIso: string;
}

export interface PreferenceConfig {
  raffleName: string;
  appBaseUrl?: string;
}

const LOCAL_BASE_URL = 'http://localhost:3000';

const PRIVATE_HOST = /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0|\[::1\])/;

/**
 * Si Mercado Pago puede llegar a esta URL. Con una URL local (pruebas en la
 * compu) rechaza `auto_return` y no puede mandar los webhooks.
 */
export function isPublicBaseUrl(url: string | undefined): url is string {
  if (!url) return false;
  try {
    return !PRIVATE_HOST.test(new URL(url).hostname);
  } catch {
    return false;
  }
}

export function paymentTitle(raffleName: string, numbers: number[]): string {
  if (numbers.length === 0) return `${raffleName} — donación`;
  return numbers.length === 1
    ? `${raffleName} — número ${numbers[0]}`
    : `${raffleName} — números ${numbers.join(', ')}`;
}

/**
 * Body de la preferencia de Checkout Pro. Excluye medios offline (Rapipago,
 * Pago Fácil, cajeros) y usa `binary_mode`: el pago se aprueba o se rechaza en
 * el momento, así nunca se acredita con la reserva ya vencida.
 */
export function buildPreferenceBody(
  input: RafflePaymentInput,
  config: PreferenceConfig,
): PreferenceRequest {
  const baseUrl = config.appBaseUrl ?? LOCAL_BASE_URL;
  const returnUrl = `${baseUrl}/?order=${input.orderId}`;
  const isPublic = isPublicBaseUrl(config.appBaseUrl);

  return {
    items: [
      {
        id: input.orderId,
        title: paymentTitle(config.raffleName, input.numbers),
        quantity: 1,
        unit_price: centsToArs(input.totalAmountCents),
        currency_id: 'ARS',
      },
    ],
    external_reference: input.orderId,
    notification_url: isPublic ? `${config.appBaseUrl}/api/webhooks/mercadopago` : undefined,
    expires: true,
    expiration_date_to: input.expiresAtIso,
    payment_methods: {
      excluded_payment_types: [{ id: 'ticket' }, { id: 'atm' }],
    },
    binary_mode: true,
    back_urls: { success: returnUrl, pending: returnUrl, failure: returnUrl },
    // MP rechaza auto_return si la URL de retorno no es pública.
    auto_return: isPublic ? 'approved' : undefined,
    statement_descriptor: config.raffleName.slice(0, 22),
  };
}
