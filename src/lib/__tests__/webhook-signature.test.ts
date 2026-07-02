import { createHmac } from 'node:crypto';
import { describe, expect, test } from 'vitest';
import { isValidWebhookSignature } from '../webhook-signature';

const SECRET = 'test-secret';

function sign(dataId: string, requestId: string, ts: string): string {
  const manifest = `id:${dataId.toLowerCase()};request-id:${requestId};ts:${ts};`;
  const v1 = createHmac('sha256', SECRET).update(manifest).digest('hex');
  return `ts=${ts},v1=${v1}`;
}

describe('isValidWebhookSignature', () => {
  test('acepta una firma válida', () => {
    // Arrange
    const xSignature = sign('12345678', 'req-abc', '1742505638683');

    // Act & Assert
    expect(
      isValidWebhookSignature({
        xSignature,
        xRequestId: 'req-abc',
        dataId: '12345678',
        secret: SECRET,
      }),
    ).toBe(true);
  });

  test('firma con data.id alfanumérico se valida en minúsculas', () => {
    const xSignature = sign('abc123', 'req-abc', '1742505638683');
    expect(
      isValidWebhookSignature({
        xSignature,
        xRequestId: 'req-abc',
        dataId: 'ABC123',
        secret: SECRET,
      }),
    ).toBe(true);
  });

  test('rechaza una firma manipulada', () => {
    const xSignature = sign('12345678', 'req-abc', '1742505638683');
    expect(
      isValidWebhookSignature({
        xSignature,
        xRequestId: 'req-abc',
        dataId: '99999999',
        secret: SECRET,
      }),
    ).toBe(false);
  });

  test('rechaza cuando falta el secret o headers', () => {
    expect(
      isValidWebhookSignature({
        xSignature: null,
        xRequestId: 'req-abc',
        dataId: '1',
        secret: SECRET,
      }),
    ).toBe(false);
    expect(
      isValidWebhookSignature({
        xSignature: 'ts=1,v1=abc',
        xRequestId: null,
        dataId: '1',
        secret: SECRET,
      }),
    ).toBe(false);
    expect(
      isValidWebhookSignature({
        xSignature: 'ts=1,v1=abc',
        xRequestId: 'req-abc',
        dataId: '1',
        secret: '',
      }),
    ).toBe(false);
  });

  test('rechaza headers x-signature malformados', () => {
    expect(
      isValidWebhookSignature({
        xSignature: 'garbage',
        xRequestId: 'req-abc',
        dataId: '1',
        secret: SECRET,
      }),
    ).toBe(false);
  });
});
