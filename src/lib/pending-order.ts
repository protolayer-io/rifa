import { LATE_PAYMENT_GRACE_MS } from './payment-status';

/** Orden en curso del comprador, tal como la muestra el modal de pago. */
export interface PendingOrder {
  orderId: string;
  /** Link de Checkout Pro; null si la orden se restauró desde `?order=`. */
  initPoint: string | null;
  /** Trama EMVCo del QR interoperable; si es null se codifica el init_point. */
  qrData: string | null;
  totalAmountCents: number;
  numbers: number[];
  expiresAt: string | null;
}

type KeyValueStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const STORAGE_KEY = 'rifa-pending-order';

function isPendingOrder(value: unknown): value is PendingOrder {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.orderId === 'string' &&
    (v.initPoint === null || typeof v.initPoint === 'string') &&
    (v.qrData === null || typeof v.qrData === 'string') &&
    typeof v.totalAmountCents === 'number' &&
    Array.isArray(v.numbers) &&
    v.numbers.every((n) => typeof n === 'number') &&
    (v.expiresAt === null || typeof v.expiresAt === 'string')
  );
}

export function savePendingOrder(storage: KeyValueStorage, order: PendingOrder): void {
  storage.setItem(STORAGE_KEY, JSON.stringify(order));
}

export function clearPendingOrder(storage: KeyValueStorage): void {
  storage.removeItem(STORAGE_KEY);
}

/**
 * Restaura la orden guardada si todavía tiene sentido mostrarla: vigente o
 * vencida hace poco (el pago puede estar acreditándose).
 */
export function loadPendingOrder(
  storage: KeyValueStorage,
  now: Date = new Date(),
): PendingOrder | null {
  const raw = storage.getItem(STORAGE_KEY);
  if (!raw) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    clearPendingOrder(storage);
    return null;
  }
  if (!isPendingOrder(parsed)) {
    clearPendingOrder(storage);
    return null;
  }
  const expiresMs = parsed.expiresAt ? new Date(parsed.expiresAt).getTime() : 0;
  if (now.getTime() > expiresMs + LATE_PAYMENT_GRACE_MS) {
    clearPendingOrder(storage);
    return null;
  }
  return parsed;
}
