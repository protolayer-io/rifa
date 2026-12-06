import { fail, ok, requireAdmin } from '@/lib/api';
import { getConfig } from '@/lib/config';
import { getLastQrError } from '@/lib/mercadopago';
import { getMpStatus, missingOAuthVariables } from '@/lib/mp-connection';
import { getCurrentRaffle } from '@/lib/raffle';
import { checkDatabaseStorage } from '@/lib/storage-check';

export const dynamic = 'force-dynamic';

/**
 * Público: solo `{ status: 'ok' }` (para chequeos de disponibilidad).
 * Con `Authorization: Bearer <ADMIN_KEY>`: diagnóstico de configuración que
 * indica QUÉ variables llegaron al proceso, sin exponer sus valores.
 */
export async function GET(request: Request) {
  if (!request.headers.get('authorization')) return ok({ status: 'ok' });
  try {
    const denied = requireAdmin(request);
    if (denied) return denied;
    const config = getConfig();
    const raffle = getCurrentRaffle();
    return ok({
      raffleName: raffle?.raffleName ?? null,
      startNumber: raffle?.startNumber ?? null,
      totalNumbers: raffle?.totalNumbers ?? null,
      unitPriceCents: raffle?.unitPriceCents ?? null,
      isPublished: Boolean(raffle?.publishedAt),
      hasMpAccessToken: Boolean(config.mpAccessToken),
      hasMpPublicKey: Boolean(config.mpPublicKey),
      mercadoPago: getMpStatus().kind,
      hasOAuthApp: missingOAuthVariables().length === 0,
      hasWebhookSecret: Boolean(config.mpWebhookSecret),
      hasAdminKey: Boolean(config.adminKey),
      appBaseUrl: config.appBaseUrl ?? null,
      posExternalId: config.mpPosExternalId,
      paymentsApi: config.mpPaymentsApi,
      commit: process.env.RAILWAY_GIT_COMMIT_SHA?.slice(0, 7) ?? null,
      lastQrError: getLastQrError(),
      // Null si la base está en un lugar persistente (o fuera de Railway).
      storageWarning: checkDatabaseStorage(config.databasePath, process.env).warning,
    });
  } catch (error) {
    // El mensaje de zod solo nombra el campo inválido, nunca valores.
    return fail(error instanceof Error ? error.message : 'Configuración inválida', 500);
  }
}
