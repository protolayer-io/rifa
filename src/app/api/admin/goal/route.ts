import { NextRequest } from 'next/server';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { GoalValidationError, saveGoal } from '@/lib/goal';

export const dynamic = 'force-dynamic';

/** Meta de recaudación en pesos (null la borra) y si se muestra el monto. */
export async function PUT(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail('Body inválido', 400);
  try {
    return ok(saveGoal(getDb(), body));
  } catch (error) {
    if (error instanceof GoalValidationError) return fail(error.message, 400);
    throw error;
  }
}
