/**
 * Arranque del servidor (Next.js llama a `register` una vez por proceso).
 * Solo en Node: inicia la reconciliación periódica de pagos.
 */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { startPaymentReconciler } = await import('./lib/reconciler');
  startPaymentReconciler();
}
