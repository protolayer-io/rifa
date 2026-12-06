/**
 * Arranque del servidor (Next.js llama a `register` una vez por proceso).
 * Solo en Node: inicia la reconciliación periódica de pagos y las copias
 * de seguridad diarias de la base.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const [{ startPaymentReconciler }, { startDailyBackups }] = await Promise.all([
    import('./lib/reconciler'),
    import('./lib/backup-scheduler'),
  ]);
  startPaymentReconciler();
  startDailyBackups();
}
