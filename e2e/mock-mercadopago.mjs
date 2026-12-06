// API de Mercado Pago simulada para los E2E (OAuth, perfil, cobros, cajas).
import { createServer } from 'node:http';

const PORT = Number(process.env.MOCK_MP_PORT ?? 3199);
/** Access Token que el simulador rechaza (para probar el error en el asistente). */
const REJECTED_TOKEN = 'APP_USR-rechazado-123456';

/** Órdenes de la API de Orders creadas en esta corrida (por id). */
const orders = new Map();
const byIdempotencyKey = new Map();
let nextOrder = 1;

const routes = {
  'GET /health': () => ({ ok: true }),
  'POST /oauth/token': () => ({
    access_token: 'APP_USR-e2e-access',
    token_type: 'bearer',
    expires_in: 15_552_000,
    scope: 'offline_access read write',
    user_id: 424242,
    refresh_token: 'TG-e2e-refresh',
    public_key: 'APP_USR-e2e-public',
    live_mode: false,
  }),
  'GET /users/me': (req) =>
    req.headers.authorization === `Bearer ${REJECTED_TOKEN}`
      ? [401, { message: 'invalid_token' }]
      : { id: 424242, nickname: 'CLUB_COMEDOR', email: 'comedor@example.com' },
  'POST /checkout/preferences': () => ({
    id: 'pref-e2e',
    init_point: 'https://www.mercadopago.com.ar/checkout/v1/redirect?pref_id=pref-e2e',
  }),
  'GET /pos': () => ({ results: [{ external_id: 'RIFASOLIDARIA1' }] }),

  // API de Orders: link (online) y QR dinámico.
  'POST /v1/orders': (req, body) => {
    const key = req.headers['x-idempotency-key'];
    if (!key) return [400, { errors: [{ code: 'empty_required_header' }] }];
    if (byIdempotencyKey.has(key)) return orders.get(byIdempotencyKey.get(key));
    const id = `ORDTST${String(nextOrder++).padStart(4, '0')}`;
    const order = {
      id,
      type: body.type,
      status: 'created',
      external_reference: body.external_reference,
      total_amount: body.total_amount,
      ...(body.type === 'online'
        ? { checkout_url: `https://www.mercadopago.com.ar/checkout/v1/redirect?order_id=${id}` }
        : { type_response: { qr_data: `00020101021243650016COM.MERCADOLIBRE0201306${id}5204970053030325802AR6304ABCD` } }),
    };
    orders.set(id, order);
    byIdempotencyKey.set(key, id);
    return order;
  },
  // Solo E2E: el comprador paga el QR de la orden con esa referencia.
  'POST /__e2e/pay': (req) => {
    const ref = new URL(req.url, 'http://localhost').searchParams.get('external_reference');
    const qr = [...orders.values()].find((o) => o.external_reference === ref && o.type === 'qr');
    if (!qr) return [404, { error: 'order_not_found' }];
    Object.assign(qr, {
      status: 'processed',
      status_detail: 'accredited',
      total_paid_amount: qr.total_amount,
      transactions: { payments: [{ id: `PAY${qr.id}`, status: 'processed', amount: qr.total_amount }] },
    });
    return { paid: qr.id };
  },
};

function route(method, path) {
  if (routes[`${method} ${path}`]) return routes[`${method} ${path}`];
  const match = method === 'GET' && path.match(/^\/v1\/orders\/([A-Za-z0-9]+)$/);
  if (match) return () => orders.get(match[1]) ?? [404, { error: 'order_not_found' }];
  return null;
}

createServer((req, res) => {
  const path = new URL(req.url ?? '/', 'http://localhost').pathname;
  const handler = route(req.method, path);
  let raw = '';
  req.on('data', (chunk) => (raw += chunk));
  req.on('end', () => {
    res.setHeader('Content-Type', 'application/json');
    if (!handler) {
      res.statusCode = 404;
      res.end(JSON.stringify({ error: 'not_found', path }));
      return;
    }
    let body = {};
    try {
      body = raw ? JSON.parse(raw) : {};
    } catch {
      // body inválido: el handler decide
    }
    const result = handler(req, body);
    const [status, payload] = Array.isArray(result) ? result : [req.method === 'POST' ? 201 : 200, result];
    res.statusCode = status;
    res.end(JSON.stringify(payload));
  });
}).listen(PORT);
