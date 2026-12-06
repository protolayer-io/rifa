import { describe, expect, test, vi } from 'vitest';
import { canPublish, runSetupChecks, type ChecksDeps } from '../setup-checks';

const API = 'https://api.mp.test';
const SITE = 'https://rifa.example';

function deps(overrides: Partial<ChecksDeps> = {}, routes: Record<string, () => Response> = {}): ChecksDeps {
  const defaults: Record<string, () => Response> = {
    [`GET ${API}/users/me`]: () => Response.json({ id: 1, nickname: 'COMEDOR' }),
    [`POST ${API}/checkout/preferences`]: () => Response.json({ id: 'pref-1' }, { status: 201 }),
    [`POST ${API}/v1/orders`]: () => Response.json({ id: 'ORD-1', checkout_url: 'https://pagar' }, { status: 201 }),
    [`GET ${API}/pos?external_id=RIFA1`]: () => Response.json({ results: [{ external_id: 'RIFA1' }] }),
    [`GET ${SITE}/api/health`]: () => Response.json({ ok: true }),
  };
  const all = { ...defaults, ...routes };
  const fetchImpl = vi.fn(async (url: string, init?: RequestInit) => {
    const handler = all[`${init?.method ?? 'GET'} ${url}`];
    if (!handler) throw new Error(`sin ruta: ${url}`);
    return handler();
  });
  return {
    accessToken: 'APP_USR-token',
    apiBaseUrl: API,
    appBaseUrl: SITE,
    posExternalId: 'RIFA1',
    fetchImpl,
    ...overrides,
  };
}

function byId(checks: Awaited<ReturnType<typeof runSetupChecks>>) {
  return Object.fromEntries(checks.map((c) => [c.id, c]));
}

describe('runSetupChecks', () => {
  test('con la API de Orders el cobro de prueba es una orden online de $1 con idempotencia', async () => {
    const d = deps({ paymentsApi: 'orders' });
    const checks = await runSetupChecks(d);
    expect(byId(checks).payment.ok).toBe(true);
    const call = vi.mocked(d.fetchImpl).mock.calls.find(([url]) => url === `${API}/v1/orders`);
    expect(call).toBeDefined();
    const init = call![1] as RequestInit;
    expect((init.headers as Record<string, string>)['X-Idempotency-Key']).toBeTruthy();
    expect(JSON.parse(String(init.body))).toMatchObject({ type: 'online', total_amount: '1.00', expiration_time: 'PT5M' });
  });

  test('todo bien: se puede publicar', async () => {
    const checks = await runSetupChecks(deps());
    expect(checks.every((c) => c.ok)).toBe(true);
    expect(byId(checks).mercadopago.detail).toMatch(/COMEDOR/);
    expect(canPublish(checks)).toBe(true);
  });

  test('sin Mercado Pago conectado no se puede publicar y dice qué hacer', async () => {
    const checks = await runSetupChecks(deps({ accessToken: null }));
    const mp = byId(checks).mercadopago;
    expect(mp.ok).toBe(false);
    expect(mp.detail).toMatch(/paso 3/);
    expect(byId(checks).payment.ok).toBe(false);
    expect(canPublish(checks)).toBe(false);
  });

  test('un token que Mercado Pago rechaza falla el chequeo', async () => {
    const checks = await runSetupChecks(
      deps({}, { [`GET ${API}/users/me`]: () => Response.json({}, { status: 401 }) }),
    );
    expect(byId(checks).mercadopago.ok).toBe(false);
    expect(canPublish(checks)).toBe(false);
  });

  test('si no se puede crear un cobro de prueba no se puede publicar', async () => {
    const checks = await runSetupChecks(
      deps({}, { [`POST ${API}/checkout/preferences`]: () => Response.json({}, { status: 403 }) }),
    );
    expect(byId(checks).payment.ok).toBe(false);
    expect(canPublish(checks)).toBe(false);
  });

  test('el QR interoperable sin caja es solo un aviso, no bloquea', async () => {
    const checks = await runSetupChecks(
      deps({}, { [`GET ${API}/pos?external_id=RIFA1`]: () => Response.json({ results: [] }) }),
    );
    const qr = byId(checks).qr;
    expect(qr.ok).toBe(false);
    expect(qr.blocking).toBe(false);
    expect(qr.detail).toMatch(/link de Mercado Pago/);
    expect(canPublish(checks)).toBe(true);
  });

  test('sin APP_BASE_URL o con el sitio caído no se puede publicar', async () => {
    expect(byId(await runSetupChecks(deps({ appBaseUrl: undefined }))).site.detail).toMatch(
      /APP_BASE_URL/,
    );
    const down = await runSetupChecks(
      deps({}, {
        [`GET ${SITE}/api/health`]: () => {
          throw new Error('ECONNREFUSED');
        },
      }),
    );
    expect(byId(down).site.ok).toBe(false);
    expect(canPublish(down)).toBe(false);
  });
});
