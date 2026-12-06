import { NextRequest } from 'next/server';
import { z } from 'zod';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { DrawValidationError, setWinningNumber } from '@/lib/draw';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({ number: z.number().int().nullable() });

/** Carga el número ganador (o lo borra con null). Devuelve quién lo compró. */
export async function PUT(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail('Escribí el número ganador', 400);
  try {
    return ok(setWinningNumber(getDb(), parsed.data.number));
  } catch (error) {
    if (error instanceof DrawValidationError) return fail(error.message, 400);
    throw error;
  }
}
