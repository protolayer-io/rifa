import { beforeEach, describe, expect, test } from 'vitest';
import {
  clearPendingOrder,
  loadPendingOrder,
  savePendingOrder,
  type PendingOrder,
} from '../pending-order';

class MemoryStorage {
  private data = new Map<string, string>();
  getItem(key: string) {
    return this.data.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.data.set(key, value);
  }
  removeItem(key: string) {
    this.data.delete(key);
  }
}

const NOW = new Date('2026-12-06T12:00:00.000Z');

function pendingOrder(overrides: Partial<PendingOrder> = {}): PendingOrder {
  return {
    orderId: '6f1c9a52-1111-4222-8333-444455556666',
    initPoint: 'https://mp.example/checkout',
    qrData: '000201...',
    totalAmountCents: 300000,
    numbers: [3, 4],
    expiresAt: '2026-12-06T12:10:00.000Z',
    ...overrides,
  };
}

let storage: MemoryStorage;

beforeEach(() => {
  storage = new MemoryStorage();
});

describe('pending order storage', () => {
  test('guarda y restaura la orden pendiente', () => {
    savePendingOrder(storage, pendingOrder());
    expect(loadPendingOrder(storage, NOW)).toEqual(pendingOrder());
  });

  test('descarta órdenes vencidas hace más del margen de gracia', () => {
    savePendingOrder(storage, pendingOrder({ expiresAt: '2026-12-06T11:00:00.000Z' }));
    expect(loadPendingOrder(storage, NOW)).toBeNull();
    expect(storage.getItem('rifa-pending-order')).toBeNull();
  });

  test('conserva órdenes vencidas hace poco (el pago puede estar acreditándose)', () => {
    savePendingOrder(storage, pendingOrder({ expiresAt: '2026-12-06T11:59:00.000Z' }));
    expect(loadPendingOrder(storage, NOW)?.orderId).toBe(pendingOrder().orderId);
  });

  test('ignora datos corruptos', () => {
    storage.setItem('rifa-pending-order', '{nope');
    expect(loadPendingOrder(storage, NOW)).toBeNull();
    storage.setItem('rifa-pending-order', JSON.stringify({ orderId: 1 }));
    expect(loadPendingOrder(storage, NOW)).toBeNull();
  });

  test('clearPendingOrder borra la orden', () => {
    savePendingOrder(storage, pendingOrder());
    clearPendingOrder(storage);
    expect(loadPendingOrder(storage, NOW)).toBeNull();
  });
});
