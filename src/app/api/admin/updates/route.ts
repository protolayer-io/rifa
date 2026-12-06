import { NextRequest } from 'next/server';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { createUpdate, listUpdates, UpdateValidationError } from '@/lib/updates';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  return ok(listUpdates(getDb()));
}

/** Publica una novedad de la causa (texto y foto opcional de la rifa). */
export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail('Body inválido', 400);
  try {
    return ok(createUpdate(getDb(), body));
  } catch (error) {
    if (error instanceof UpdateValidationError) return fail(error.message, 400);
    throw error;
  }
}
