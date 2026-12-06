import { NextRequest } from 'next/server';
import { z } from 'zod';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { saveDonationSettings } from '@/lib/donations';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({ enabled: z.boolean() });

/** Activar o desactivar "Doná lo que quieras". */
export async function PUT(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail('Datos inválidos', 400);
  return ok(saveDonationSettings(getDb(), parsed.data));
}
