import { NextRequest } from 'next/server';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import {
  getRaffleSettings,
  RangeConflictError,
  saveRaffleSettings,
  SettingsValidationError,
} from '@/lib/settings';

export const dynamic = 'force-dynamic';

/** Configuración actual de la rifa (null si todavía no se cargó). */
export async function GET(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  return ok(getRaffleSettings(getDb()));
}

/** Guarda la configuración (asistente paso 2 y panel). No cambia la publicación. */
export async function PUT(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail('Body inválido', 400);
  }
  try {
    return ok(saveRaffleSettings(getDb(), body));
  } catch (error) {
    if (error instanceof SettingsValidationError) return fail(error.message, 400);
    if (error instanceof RangeConflictError) return fail(error.message, 409);
    console.error('PUT /api/admin/settings', error);
    return fail('No se pudo guardar la configuración', 500);
  }
}
