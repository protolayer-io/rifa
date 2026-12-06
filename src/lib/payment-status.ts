/** Estados que muestra el modal de pago del comprador. */
export type ModalStatus = 'waiting' | 'paid' | 'conflict' | 'expired' | 'cancelled';

/** Tras vencer la reserva se sigue consultando: el pago puede llegar tarde. */
export const LATE_PAYMENT_GRACE_MS = 3 * 60_000;

const WAITING_POLL_MS = 4000;
const AFTER_EXPIRY_POLL_MS = 10_000;

const API_TO_MODAL: Record<string, ModalStatus> = {
  pending: 'waiting',
  paid: 'paid',
  conflict: 'conflict',
  expired: 'expired',
  cancelled: 'cancelled',
};

export function modalStatusFromApi(apiStatus: string): ModalStatus {
  return API_TO_MODAL[apiStatus] ?? 'waiting';
}

export function isFinalStatus(status: ModalStatus): boolean {
  return status === 'paid' || status === 'conflict' || status === 'cancelled';
}

export function shouldKeepPolling(
  status: ModalStatus,
  expiresAt: string | null,
  now: Date = new Date(),
): boolean {
  if (status === 'waiting') return true;
  if (status !== 'expired' || !expiresAt) return false;
  return now.getTime() < new Date(expiresAt).getTime() + LATE_PAYMENT_GRACE_MS;
}

export function pollIntervalMs(status: ModalStatus): number {
  return status === 'expired' ? AFTER_EXPIRY_POLL_MS : WAITING_POLL_MS;
}
