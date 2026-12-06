// API de Mercado Pago simulada para los E2E (OAuth, perfil, cobros, cajas).
import { createServer } from 'node:http';

const PORT = Number(process.env.MOCK_MP_PORT ?? 3199);
/** Access Token que el simulador rechaza (para probar el error en el asistente). */
const REJECTED_TOKEN = 'APP_USR-rechazado-123456';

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
};

createServer((req, res) => {
  const path = new URL(req.url ?? '/', 'http://localhost').pathname;
  const handler = routes[`${req.method} ${path}`];
  req.resume();
  res.setHeader('Content-Type', 'application/json');
  if (!handler) {
    res.statusCode = 404;
    res.end(JSON.stringify({ error: 'not_found', path }));
    return;
  }
  const result = handler(req);
  const [status, body] = Array.isArray(result) ? result : [req.method === 'POST' ? 201 : 200, result];
  res.statusCode = status;
  res.end(JSON.stringify(body));
}).listen(PORT);
