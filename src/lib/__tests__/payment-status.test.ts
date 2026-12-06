import { describe, expect, test } from 'vitest';
import {
  isFinalStatus,
  modalStatusFromApi,
  pollIntervalMs,
  shouldKeepPolling,
} from '../payment-status';

const EXPIRES = '2026-12-06T12:00:00.000Z';

describe('modalStatusFromApi', () => {
  test('mapea cada estado de la API a un estado del modal', () => {
    expect(modalStatusFromApi('pending')).toBe('waiting');
    expect(modalStatusFromApi('paid')).toBe('paid');
    expect(modalStatusFromApi('conflict')).toBe('conflict');
    expect(modalStatusFromApi('expired')).toBe('expired');
    expect(modalStatusFromApi('cancelled')).toBe('cancelled');
  });

  test('estados desconocidos se tratan como espera', () => {
    expect(modalStatusFromApi('raro')).toBe('waiting');
  });
});

describe('shouldKeepPolling', () => {
  test('sigue consultando mientras espera el pago', () => {
    expect(shouldKeepPolling('waiting', EXPIRES, new Date('2026-12-06T13:00:00Z'))).toBe(true);
  });

  test('tras vencer sigue consultando unos minutos por si el pago llega tarde', () => {
    expect(shouldKeepPolling('expired', EXPIRES, new Date('2026-12-06T12:01:00Z'))).toBe(true);
    expect(shouldKeepPolling('expired', EXPIRES, new Date('2026-12-06T12:10:00Z'))).toBe(false);
  });

  test('corta en estados finales', () => {
    for (const status of ['paid', 'conflict', 'cancelled'] as const) {
      expect(shouldKeepPolling(status, EXPIRES, new Date('2026-12-06T11:00:00Z'))).toBe(false);
    }
  });
});

describe('isFinalStatus / pollIntervalMs', () => {
  test('paid, conflict y cancelled son finales; expired y waiting no', () => {
    expect(isFinalStatus('paid')).toBe(true);
    expect(isFinalStatus('conflict')).toBe(true);
    expect(isFinalStatus('cancelled')).toBe(true);
    expect(isFinalStatus('expired')).toBe(false);
    expect(isFinalStatus('waiting')).toBe(false);
  });

  test('consulta más espaciado después de vencer', () => {
    expect(pollIntervalMs('expired')).toBeGreaterThan(pollIntervalMs('waiting'));
  });
});
