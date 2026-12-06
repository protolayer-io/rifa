import { randomUUID } from 'node:crypto';
import type { FetchImpl } from './mp-oauth';

export type CheckId = 'mercadopago' | 'payment' | 'qr' | 'site';

export interface SetupCheck {
  id: CheckId;
  title: string;
  ok: boolean;
  /** Si falla, no se puede publicar. */
  blocking: boolean;
  /** Explicación en lenguaje simple (qué pasó o qué hacer). */
  detail: string;
}

export interface ChecksDeps {
  accessToken: string | null;
  apiBaseUrl: string;
  appBaseUrl: string | undefined;
  posExternalId: string;
  fetchImpl: FetchImpl;
  /** Con qué API se cobra (MP_COBROS_API). */
  paymentsApi?: 'legacy' | 'orders';
}

const TIMEOUT_MS = 8000;
const TEST_PAYMENT_MINUTES = 5;

async function call(deps: ChecksDeps, url: string, init: RequestInit = {}): Promise<Response> {
  return deps.fetchImpl(url, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });
}

function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

async function checkMercadoPago(deps: ChecksDeps): Promise<SetupCheck> {
  const base = { id: 'mercadopago' as const, title: 'Mercado Pago conectado', blocking: true };
  if (!deps.accessToken) {
    return { ...base, ok: false, detail: 'Volvé al paso 3 y conectá Mercado Pago.' };
  }
  try {
    const res = await call(deps, `${deps.apiBaseUrl}/users/me`, {
      headers: authHeaders(deps.accessToken),
    });
    if (!res.ok) {
      return {
        ...base,
        ok: false,
        detail: 'Mercado Pago no acepta la conexión. Volvé al paso 3 y conectá la cuenta de nuevo.',
      };
    }
    const me = (await res.json()) as { nickname?: string; email?: string };
    const who = me.nickname ?? me.email;
    return { ...base, ok: true, detail: who ? `Cuenta: ${who}` : 'La conexión funciona.' };
  } catch {
    return { ...base, ok: false, detail: 'No pudimos comunicarnos con Mercado Pago. Probá de nuevo en un rato.' };
  }
}

/** Crea un cobro de prueba de $1 que vence en 5 minutos y nunca se muestra. */
async function checkPayment(deps: ChecksDeps): Promise<SetupCheck> {
  const base = { id: 'payment' as const, title: 'Se pueden crear cobros', blocking: true };
  if (!deps.accessToken) return { ...base, ok: false, detail: 'Primero conectá Mercado Pago.' };
  const now = new Date();
  try {
    const res =
      deps.paymentsApi === 'orders'
        ? await call(deps, `${deps.apiBaseUrl}/v1/orders`, {
            method: 'POST',
            headers: { ...authHeaders(deps.accessToken), 'X-Idempotency-Key': randomUUID() },
            body: JSON.stringify({
              type: 'online',
              processing_mode: 'manual',
              capture_mode: 'automatic_async',
              total_amount: '1.00',
              expiration_time: `PT${TEST_PAYMENT_MINUTES}M`,
              items: [{ title: 'Prueba de configuración', unit_price: '1.00', quantity: 1 }],
            }),
          })
        : await call(deps, `${deps.apiBaseUrl}/checkout/preferences`, {
            method: 'POST',
            headers: authHeaders(deps.accessToken),
            body: JSON.stringify({
              items: [{ title: 'Prueba de configuración', quantity: 1, unit_price: 1, currency_id: 'ARS' }],
              expires: true,
              expiration_date_from: now.toISOString(),
              expiration_date_to: new Date(now.getTime() + TEST_PAYMENT_MINUTES * 60_000).toISOString(),
            }),
          });
    return res.ok
      ? { ...base, ok: true, detail: 'Mercado Pago aceptó un cobro de prueba.' }
      : {
          ...base,
          ok: false,
          detail:
            'Mercado Pago no dejó crear un cobro. Revisá que tu cuenta esté verificada y probá de nuevo.',
        };
  } catch {
    return { ...base, ok: false, detail: 'No pudimos comunicarnos con Mercado Pago. Probá de nuevo en un rato.' };
  }
}

async function checkQr(deps: ChecksDeps): Promise<SetupCheck> {
  const base = { id: 'qr' as const, title: 'QR para cualquier billetera', blocking: false };
  const fallback = {
    ...base,
    ok: false,
    detail:
      'Se configura solo con el primer pago. Si no funciona, se va a usar el link de Mercado Pago (también sirve).',
  };
  if (!deps.accessToken) return fallback;
  try {
    const res = await call(deps, `${deps.apiBaseUrl}/pos?external_id=${deps.posExternalId}`, {
      headers: authHeaders(deps.accessToken),
    });
    const json = (await res.json().catch(() => ({}))) as { results?: { external_id?: string }[] };
    const found = res.ok && json.results?.some((p) => p.external_id === deps.posExternalId);
    return found
      ? { ...base, ok: true, detail: 'Tu caja de Mercado Pago ya está lista.' }
      : fallback;
  } catch {
    return fallback;
  }
}

async function checkSite(deps: ChecksDeps): Promise<SetupCheck> {
  const base = { id: 'site' as const, title: 'El sitio se ve desde internet', blocking: true };
  if (!deps.appBaseUrl) {
    return {
      ...base,
      ok: false,
      detail: 'El dueño del sitio tiene que configurar APP_BASE_URL con la dirección pública.',
    };
  }
  try {
    const res = await call(deps, `${deps.appBaseUrl}/api/health`);
    return res.ok
      ? { ...base, ok: true, detail: deps.appBaseUrl }
      : { ...base, ok: false, detail: `${deps.appBaseUrl} no responde bien. Avisale al dueño del sitio.` };
  } catch {
    return { ...base, ok: false, detail: `No pudimos abrir ${deps.appBaseUrl}. Avisale al dueño del sitio.` };
  }
}

export async function runSetupChecks(deps: ChecksDeps): Promise<SetupCheck[]> {
  return Promise.all([checkMercadoPago(deps), checkPayment(deps), checkQr(deps), checkSite(deps)]);
}

export function canPublish(checks: SetupCheck[]): boolean {
  return checks.every((check) => check.ok || !check.blocking);
}
