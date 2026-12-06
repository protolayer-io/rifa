import { NextRequest } from 'next/server';
import { z } from 'zod';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { ImageValidationError, reorderImages } from '@/lib/images';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({ ids: z.array(z.string()).max(20) });

/** Nuevo orden de las fotos; la primera es la principal. */
export async function PUT(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail('Datos inválidos', 400);
  try {
    reorderImages(getDb(), parsed.data.ids);
    return ok({ ordered: true });
  } catch (error) {
    if (error instanceof ImageValidationError) return fail(error.message, 400);
    throw error;
  }
}
