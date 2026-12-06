/**
 * Arranque del servidor (Next.js llama a `register` una vez por proceso).
 * Solo en Node: avisa si la base no está en un lugar persistente, e inicia la
 * reconciliación periódica de pagos, las copias de seguridad diarias y la
 * renovación del token de Mercado Pago.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const [
    { getConfig },
    { checkDatabaseStorage },
    { startPaymentReconciler },
    { startDailyBackups },
    { startMpTokenRefresher },
  ] = await Promise.all([
    import('./lib/config'),
    import('./lib/storage-check'),
    import('./lib/reconciler'),
    import('./lib/backup-scheduler'),
    import('./lib/mp-refresher'),
  ]);
  const storage = checkDatabaseStorage(getConfig().databasePath, process.env);
  if (storage.warning) console.error(`⚠️  ${storage.warning}`);
  startPaymentReconciler();
  startDailyBackups();
  startMpTokenRefresher();
}
