import { ok, requireAdmin } from '@/lib/api';
import { getConfig } from '@/lib/config';
import { getActiveAccessToken } from '@/lib/mp-connection';
import { canPublish, runSetupChecks } from '@/lib/setup-checks';

export const dynamic = 'force-dynamic';

/** Paso 4: chequeos automáticos antes de publicar. */
export async function GET(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const config = getConfig();
  const checks = await runSetupChecks({
    accessToken: getActiveAccessToken(),
    apiBaseUrl: config.mpApiBaseUrl,
    paymentsApi: config.mpPaymentsApi,
    appBaseUrl: config.appBaseUrl,
    posExternalId: config.mpPosExternalId,
    fetchImpl: fetch,
  });
  return ok({ checks, canPublish: canPublish(checks) });
}
