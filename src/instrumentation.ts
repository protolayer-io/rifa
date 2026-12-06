/**
 * Arranque del servidor (Next.js llama a `register` una vez por proceso).
 * Solo en Node: avisa si la base no está en un lugar persistente, e inicia la
 * reconciliación periódica de pagos y las copias de seguridad diarias.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const [
    { getConfig },
    { checkDatabaseStorage },
    { startPaymentReconciler },
    { startDailyBackups },
  ] = await Promise.all([
    import('./lib/config'),
    import('./lib/storage-check'),
    import('./lib/reconciler'),
    import('./lib/backup-scheduler'),
  ]);
  const storage = checkDatabaseStorage(getConfig().databasePath, process.env);
  if (storage.warning) console.error(`⚠️  ${storage.warning}`);
  startPaymentReconciler();
  startDailyBackups();
}
