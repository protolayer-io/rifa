import { getDb } from './db';
import { findApprovedPayment } from './checkout';
import { getActiveAccessToken } from './mp-connection';
import { reconcileRecentlyExpired } from './payments';

const INTERVAL_MS = 2 * 60_000;
const WINDOW_MINUTES = 60;

declare global {
  var __rifaReconciler: NodeJS.Timeout | undefined;
}

/**
 * Cada 2 minutos revisa en Mercado Pago las órdenes vencidas en la última
 * hora: si alguna tiene un pago aprobado cuyo webhook se perdió, la marca
 * pagada aunque el comprador ya haya cerrado la página.
 */
export function startPaymentReconciler(): void {
  if (globalThis.__rifaReconciler) return;

  let isRunning = false;
  const tick = async () => {
    // La cuenta se puede conectar o desconectar con el sitio andando.
    if (isRunning || !getActiveAccessToken()) return;
    isRunning = true;
    try {
      const db = getDb();
      const recovered = await reconcileRecentlyExpired(db, (orderId) => findApprovedPayment(db, orderId), {
        windowMinutes: WINDOW_MINUTES,
        onError: (orderId, error) =>
          console.error(`Reconciliación: falló la consulta de la orden ${orderId}`, error),
      });
      if (recovered > 0) console.info(`Reconciliación: ${recovered} pago(s) recuperado(s)`);
    } catch (error) {
      console.error('Reconciliación de pagos falló', error);
    } finally {
      isRunning = false;
    }
  };

  globalThis.__rifaReconciler = setInterval(tick, INTERVAL_MS);
  globalThis.__rifaReconciler.unref();
}
