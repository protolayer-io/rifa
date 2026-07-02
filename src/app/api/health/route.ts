import { fail, ok } from '@/lib/api';
import { getConfig } from '@/lib/config';

export const dynamic = 'force-dynamic';

/**
 * Diagnóstico de configuración: indica QUÉ variables llegaron al proceso
 * sin exponer sus valores. Útil para verificar deploys (Railway, VPS, etc.).
 */
export async function GET() {
  try {
    const config = getConfig();
    return ok({
      raffleName: config.raffleName,
      totalNumbers: config.totalNumbers,
      pricePerNumberArs: config.pricePerNumberArs,
      hasMpAccessToken: Boolean(config.mpAccessToken),
      hasMpPublicKey: Boolean(config.mpPublicKey),
      hasWebhookSecret: Boolean(config.mpWebhookSecret),
      hasAdminKey: Boolean(config.adminKey),
      appBaseUrl: config.appBaseUrl ?? null,
    });
  } catch (error) {
    // El mensaje de zod solo nombra el campo inválido, nunca valores.
    return fail(error instanceof Error ? error.message : 'Configuración inválida', 500);
  }
}
