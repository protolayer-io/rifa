import { NextRequest } from 'next/server';
import { z } from 'zod';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { deleteImage, getImagesDir, updateImageAlt } from '@/lib/images';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

const altSchema = z.object({ alt: z.string().max(1000) });

/** Cambia el texto alternativo (descripción de la foto). */
export async function PATCH(request: NextRequest, { params }: Params) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const parsed = altSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail('Datos inválidos', 400);
  const { id } = await params;
  if (!updateImageAlt(getDb(), id, parsed.data.alt)) return fail('Foto no encontrada', 404);
  return ok({ updated: true });
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const { id } = await params;
  if (!deleteImage(getDb(), getImagesDir(), id)) return fail('Foto no encontrada', 404);
  return ok({ deleted: true });
}
