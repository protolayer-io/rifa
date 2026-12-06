import { NextRequest } from 'next/server';
import { z } from 'zod';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { isMercadoPagoReady } from '@/lib/mp-connection';
import { getRaffleSettings, setPublished } from '@/lib/settings';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({ published: z.boolean() });

/** Pausar o reanudar las ventas: no borra órdenes ni configuración. */
export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail('Body inválido', 400);
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return fail('Datos inválidos', 400);

  const db = getDb();
  if (!getRaffleSettings(db)) return fail('Primero hay que configurar la rifa', 409);
  if (parsed.data.published && !isMercadoPagoReady()) {
    return fail('Para reanudar las ventas, primero conectá Mercado Pago.', 409);
  }
  setPublished(db, parsed.data.published);
  return ok({ published: parsed.data.published });
}
