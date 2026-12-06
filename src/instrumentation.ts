/**
 * Arranque del servidor (Next.js llama a `register` una vez por proceso).
 * Solo en Node: inicia la reconciliación periódica de pagos.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const [{ getConfig }, { checkDatabaseStorage }, { startPaymentReconciler }] = await Promise.all([
    import('./lib/config'),
    import('./lib/storage-check'),
    import('./lib/reconciler'),
  ]);
  const storage = checkDatabaseStorage(getConfig().databasePath, process.env);
  if (storage.warning) console.error(`⚠️  ${storage.warning}`);
  startPaymentReconciler();
}
