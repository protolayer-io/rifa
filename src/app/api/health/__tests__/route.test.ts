import { beforeEach, describe, expect, test, vi } from 'vitest';
import { resetConfigCache } from '@/lib/config';
import { resetRateLimits } from '@/lib/rate-limit';

vi.mock('@/lib/mercadopago', () => ({ getLastQrError: () => 'error crudo de MP con ids' }));

const { GET } = await import('../route');
const KEY = 'clave-admin-de-prueba-larga';

function request(auth?: string): Request {
  return new Request('http://localhost/api/health', {
    headers: { 'x-forwarded-for': '1.2.3.4', ...(auth ? { authorization: `Bearer ${auth}` } : {}) },
  });
}

beforeEach(() => {
  process.env.ADMIN_KEY = KEY;
  resetConfigCache();
  resetRateLimits();
});

describe('GET /api/health', () => {
  test('sin autorización solo informa que está vivo', async () => {
    const res = await GET(request());
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.data).toEqual({ status: 'ok' });
  });

  test('con la clave de admin devuelve el diagnóstico completo', async () => {
    const json = await (await GET(request(KEY))).json();

    expect(json.data.lastQrError).toBe('error crudo de MP con ids');
    expect(json.data.hasAdminKey).toBe(true);
    expect(json.data).toHaveProperty('storageWarning', null);
  });

  test('con una clave incorrecta responde 401', async () => {
    expect((await GET(request('mala'))).status).toBe(401);
  });
});
