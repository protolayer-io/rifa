import { describe, expect, test } from 'vitest';
import { buildPreferenceBody, isPublicBaseUrl, paymentTitle } from '../preference';

const INPUT = {
  orderId: 'order-1',
  numbers: [3, 4],
  totalAmountCents: 300000,
  expiresAtIso: '2026-12-06T15:00:00.000Z',
};

describe('buildPreferenceBody', () => {
  test('excluye medios de pago offline y usa modo binario', () => {
    const body = buildPreferenceBody(INPUT, {
      raffleName: 'Rifa',
      appBaseUrl: 'https://rifa.example.com',
    });

    expect(body.payment_methods?.excluded_payment_types).toEqual([
      { id: 'ticket' },
      { id: 'atm' },
    ]);
    expect(body.binary_mode).toBe(true);
  });

  test('arma back_urls, notification_url y auto_return con la URL pública', () => {
    const body = buildPreferenceBody(INPUT, {
      raffleName: 'Rifa',
      appBaseUrl: 'https://rifa.example.com',
    });

    expect(body.notification_url).toBe('https://rifa.example.com/api/webhooks/mercadopago');
    expect(body.back_urls?.success).toBe('https://rifa.example.com/?order=order-1');
    expect(body.auto_return).toBe('approved');
    expect(body.external_reference).toBe('order-1');
    expect(body.expiration_date_to).toBe(INPUT.expiresAtIso);
    expect(body.items[0].unit_price).toBe(3000);
  });

  test('sin URL pública no manda notification_url ni auto_return', () => {
    const body = buildPreferenceBody(INPUT, { raffleName: 'Rifa' });

    expect(body.notification_url).toBeUndefined();
    // MP rechaza auto_return si back_urls.success no es una URL pública.
    expect(body.auto_return).toBeUndefined();
    expect(body.back_urls?.success).toBe('http://localhost:3000/?order=order-1');
  });

  test.each(['http://localhost:3000', 'http://127.0.0.1:3000', 'http://192.168.1.6:3000', 'http://10.0.0.2'])(
    'con APP_BASE_URL local (%s) vuelve al sitio pero sin auto_return ni notification_url',
    (appBaseUrl) => {
      const body = buildPreferenceBody(INPUT, { raffleName: 'Rifa', appBaseUrl });

      expect(body.auto_return).toBeUndefined();
      expect(body.notification_url).toBeUndefined();
      expect(body.back_urls?.success).toBe(`${appBaseUrl}/?order=order-1`);
    },
  );
});

describe('isPublicBaseUrl', () => {
  test.each([
    ['https://rifa.example.com', true],
    ['https://rifa-production.up.railway.app', true],
    ['http://localhost:3000', false],
    ['http://127.0.0.1:3000', false],
    ['http://192.168.1.6:3000', false],
    ['http://172.16.0.5', false],
    ['http://10.1.2.3', false],
    ['no es una url', false],
    [undefined, false],
  ])('%s → %s', (url, expected) => {
    expect(isPublicBaseUrl(url)).toBe(expected);
  });
});

describe('paymentTitle', () => {
  test('singular y plural', () => {
    expect(paymentTitle('Rifa', [7])).toBe('Rifa — número 7');
    expect(paymentTitle('Rifa', [7, 8])).toBe('Rifa — números 7, 8');
  });
});

describe('paymentTitle de una donación', () => {
  test('sin números dice "donación"', () => {
    expect(paymentTitle('Rifa del Comedor', [])).toBe('Rifa del Comedor — donación');
  });
});
