import { NextRequest } from 'next/server';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { DrawValidationError, getDraw, saveDraw } from '@/lib/draw';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  return ok(getDraw(getDb()));
}

/** Premio, fecha y hora (de Argentina) y forma del sorteo. */
export async function PUT(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail('Body inválido', 400);
  try {
    return ok(saveDraw(getDb(), body));
  } catch (error) {
    if (error instanceof DrawValidationError) return fail(error.message, 400);
    throw error;
  }
}
