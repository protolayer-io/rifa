import { createHmac, timingSafeEqual } from 'node:crypto';

export interface WebhookSignatureInput {
  /** Header `x-signature` completo: "ts=...,v1=..." */
  xSignature: string | null;
  /** Header `x-request-id`. */
  xRequestId: string | null;
  /** Query param `data.id` de la notificación. */
  dataId: string | null;
  secret: string;
}

/**
 * Valida la firma de un webhook de Mercado Pago.
 * HMAC-SHA256(secret, `id:{data.id};request-id:{x-request-id};ts:{ts};`).
 * Si data.id es alfanumérico, Mercado Pago lo firma en minúsculas.
 */
export function isValidWebhookSignature(input: WebhookSignatureInput): boolean {
  const { xSignature, xRequestId, dataId, secret } = input;
  if (!xSignature || !xRequestId || !dataId || !secret) return false;

  const parts = new Map<string, string>();
  for (const part of xSignature.split(',')) {
    const [key, ...rest] = part.split('=');
    if (key && rest.length > 0) parts.set(key.trim(), rest.join('=').trim());
  }
  const ts = parts.get('ts');
  const v1 = parts.get('v1');
  if (!ts || !v1) return false;

  const manifest = `id:${dataId.toLowerCase()};request-id:${xRequestId};ts:${ts};`;
  const expected = createHmac('sha256', secret).update(manifest).digest('hex');

  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(v1, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}
