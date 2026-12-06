import { beforeEach, describe, expect, test } from 'vitest';
import { requireAdmin } from '../api';
import { resetConfigCache } from '../config';
import { resetRateLimits } from '../rate-limit';

const KEY = 'clave-admin-de-prueba-larga';

function request(auth: string | null, ip = '1.2.3.4'): Request {
  const headers: Record<string, string> = { 'x-forwarded-for': ip };
  if (auth !== null) headers.authorization = `Bearer ${auth}`;
  return new Request('http://localhost/api/admin/orders', { headers });
}

beforeEach(() => {
  process.env.ADMIN_KEY = KEY;
  delete process.env.TRUSTED_PROXY_HOPS;
  resetConfigCache();
  resetRateLimits();
});

describe('requireAdmin', () => {
  test('deja pasar con la clave correcta', () => {
    expect(requireAdmin(request(KEY))).toBeNull();
  });

  test('rechaza con 401 una clave incorrecta', () => {
    expect(requireAdmin(request('mala'))?.status).toBe(401);
  });

  test('tras 10 intentos fallidos bloquea la IP con 429, incluso con la clave correcta', () => {
    for (let i = 0; i < 10; i++) requireAdmin(request(`mala-${i}`));

    expect(requireAdmin(request(KEY))?.status).toBe(429);
    // Otra IP no queda bloqueada.
    expect(requireAdmin(request(KEY, '5.6.7.8'))).toBeNull();
  });

  test('los accesos correctos no consumen el cupo de intentos', () => {
    for (let i = 0; i < 20; i++) expect(requireAdmin(request(KEY))).toBeNull();
  });

  test('sin ADMIN_KEY configurada nadie entra', () => {
    delete process.env.ADMIN_KEY;
    resetConfigCache();
    expect(requireAdmin(request(''))?.status).toBe(401);
  });
});
