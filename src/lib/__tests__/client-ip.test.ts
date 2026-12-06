import { describe, expect, test } from 'vitest';
import { getClientIp } from '../client-ip';

function headers(xff?: string): Headers {
  return new Headers(xff ? { 'x-forwarded-for': xff } : {});
}

describe('getClientIp', () => {
  test('con 1 proxy toma el último salto (el que agregó el proxy propio)', () => {
    expect(getClientIp(headers('6.6.6.6, 1.2.3.4'), 1)).toBe('1.2.3.4');
  });

  test('con 2 proxies (ej. Cloudflare + Railway) toma el anteúltimo', () => {
    expect(getClientIp(headers('6.6.6.6, 1.2.3.4, 10.0.0.1'), 2)).toBe('1.2.3.4');
  });

  test('con 0 proxies no confía en x-forwarded-for', () => {
    expect(getClientIp(headers('1.2.3.4'), 0)).toBeNull();
  });

  test('sin header o con menos saltos de los esperados devuelve null', () => {
    expect(getClientIp(headers(), 1)).toBeNull();
    expect(getClientIp(headers('1.2.3.4'), 2)).toBeNull();
  });
});
