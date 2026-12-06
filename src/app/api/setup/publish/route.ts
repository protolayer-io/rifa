import { NextRequest } from 'next/server';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { isMercadoPagoReady } from '@/lib/mp-connection';
import { getRaffleSettings, markSetupCompleted, setPublished } from '@/lib/settings';

export const dynamic = 'force-dynamic';

/** Paso 4: publica la rifa y termina el asistente. */
export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const db = getDb();
  if (!getRaffleSettings(db)) return fail('Faltan los datos de la rifa: volvé al paso 2.', 409);
  if (!isMercadoPagoReady()) return fail('Falta conectar Mercado Pago: volvé al paso 3.', 409);
  markSetupCompleted(db);
  setPublished(db, true);
  return ok({ published: true });
}
