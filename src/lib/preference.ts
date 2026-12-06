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

export function paymentTitle(raffleName: string, numbers: number[]): string {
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
    notification_url: config.appBaseUrl
      ? `${config.appBaseUrl}/api/webhooks/mercadopago`
      : undefined,
    expires: true,
    expiration_date_to: input.expiresAtIso,
    payment_methods: {
      excluded_payment_types: [{ id: 'ticket' }, { id: 'atm' }],
    },
    binary_mode: true,
    back_urls: { success: returnUrl, pending: returnUrl, failure: returnUrl },
    // MP rechaza auto_return si la URL de retorno no es pública.
    auto_return: config.appBaseUrl ? 'approved' : undefined,
    statement_descriptor: config.raffleName.slice(0, 22),
  };
}
