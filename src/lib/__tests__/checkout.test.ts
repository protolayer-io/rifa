import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { resetConfigCache } from '../config';
import { createDb, type Db } from '../db';
import { createOrder, getOrder } from '../orders';

const legacy = vi.hoisted(() => ({
  createRafflePreference: vi.fn(async () => ({ id: 'pref-1', initPoint: 'https://mp/legacy' })),
  createDynamicQrOrder: vi.fn(async () => ({ qrData: 'legacy-qr', inStoreOrderId: 'x' })),
  findApprovedPaymentByOrder: vi.fn(async () => null),
  ensureQrPos: vi.fn(async () => {}),
}));
vi.mock('../mercadopago', () => legacy);
vi.mock('../mp-connection', () => ({ getActiveAccessToken: () => 'token-de-prueba' }));

const { createCheckout, fetchOrderPayment, findApprovedPayment } = await import('../checkout');

type Handler = (url: string, init?: RequestInit) => Response;
let handler: Handler;
let db: Db;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

let nextNumber = 1;
function newOrder() {
  return createOrder(db, { buyerName: 'Ana', buyerContact: 'a@b.com', numbers: [nextNumber++], unitPriceCents: 250000, startNumber: 1, totalNumbers: 10, reservationMinutes: 15 });
}

beforeEach(() => {
  process.env.MP_API_BASE_URL = 'https://mp.test';
  process.env.MP_COBROS_API = 'orders';
  resetConfigCache();
  db = createDb(':memory:');
  nextNumber = 1;
  vi.clearAllMocks();
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => handler(url, init)));
});

afterEach(() => {
  vi.unstubAllGlobals();
  delete process.env.MP_COBROS_API;
  delete process.env.MP_API_BASE_URL;
  resetConfigCache();
});

describe('createCheckout con la API de Orders', () => {
  test('crea el link y el QR y guarda los dos ids', async () => {
    handler = (_url, init) => {
      const body = JSON.parse(String(init?.body));
      return body.type === 'online'
        ? json({ id: 'ORD-ON', checkout_url: 'https://mp/pagar' }, 201)
        : json({ id: 'ORD-QR', type_response: { qr_data: '000201qr' } }, 201);
    };
    const order = newOrder();

    expect(await createCheckout(db, order)).toEqual({ initPoint: 'https://mp/pagar', qrData: '000201qr' });
    expect(getOrder(db, order.id)?.mpOrderIds).toEqual(['ORD-ON', 'ORD-QR']);
    expect(legacy.createRafflePreference).not.toHaveBeenCalled();
  });

  test('si la caja no existe la crea y reintenta el QR', async () => {
    let qrAttempts = 0;
    handler = (_url, init) => {
      const body = JSON.parse(String(init?.body));
      if (body.type === 'online') return json({ id: 'ORD-ON', checkout_url: 'https://mp/pagar' }, 201);
      qrAttempts++;
      return qrAttempts === 1 ? json({ errors: [{ code: 'pos_not_found' }] }, 400) : json({ id: 'ORD-QR', type_response: { qr_data: 'qr' } }, 201);
    };
    expect((await createCheckout(db, newOrder())).qrData).toBe('qr');
    expect(legacy.ensureQrPos).toHaveBeenCalledTimes(1);
  });

  test('sin QR se usa el link; sin link falla', async () => {
    handler = (_url, init) =>
      JSON.parse(String(init?.body)).type === 'online' ? json({ id: 'ORD-ON', checkout_url: 'https://mp/pagar' }, 201) : json({}, 500);
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await createCheckout(db, newOrder())).toEqual({ initPoint: 'https://mp/pagar', qrData: null });

    handler = () => json({ errors: [{ code: 'invalid' }] }, 400);
    await expect(createCheckout(db, newOrder())).rejects.toThrow(/400/);
  });
});

describe('createCheckout con la API vieja', () => {
  test('usa la preferencia y el QR Instore', async () => {
    process.env.MP_COBROS_API = 'legacy';
    resetConfigCache();
    const order = newOrder();
    expect(await createCheckout(db, order)).toEqual({ initPoint: 'https://mp/legacy', qrData: 'legacy-qr' });
    expect(getOrder(db, order.id)?.mpPreferenceId).toBe('pref-1');
  });
});

describe('buscar el pago', () => {
  test('con órdenes de Orders consulta cada una; la procesada es el pago', async () => {
    const order = newOrder();
    db.prepare('UPDATE orders SET mp_order_ids = ? WHERE id = ?').run(JSON.stringify(['ORD-ON', 'ORD-QR']), order.id);
    handler = (url) =>
      url.endsWith('ORD-QR')
        ? json({ id: 'ORD-QR', status: 'processed', external_reference: order.id, total_paid_amount: '2500.00', transactions: { payments: [{ id: 'PAY-1' }] } })
        : json({ id: 'ORD-ON', status: 'created' });

    expect(await findApprovedPayment(db, order.id)).toEqual({ id: 'PAY-1', externalReference: order.id, transactionAmount: 2500 });
    expect(legacy.findApprovedPaymentByOrder).not.toHaveBeenCalled();
  });

  test('una orden de antes de la migración se busca con la API vieja', async () => {
    const order = newOrder();
    await findApprovedPayment(db, order.id);
    expect(legacy.findApprovedPaymentByOrder).toHaveBeenCalledWith(order.id);
  });

  test('fetchOrderPayment (webhook "order") consulta la orden por id', async () => {
    handler = () => json({ id: 'ORD-1', status: 'processed', external_reference: 'ref', total_paid_amount: '10.00' });
    expect(await fetchOrderPayment('ORD-1')).toEqual({ id: 'ORD-1', externalReference: 'ref', transactionAmount: 10 });
    handler = () => json({}, 404);
    expect(await fetchOrderPayment('ORD-2')).toBeNull();
  });
});
