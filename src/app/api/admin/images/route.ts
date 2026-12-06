import { NextRequest } from 'next/server';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { addImage, getImagesDir, ImageValidationError, listImages, MAX_IMAGE_BYTES } from '@/lib/images';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  return ok(listImages(getDb()));
}

/** Sube una foto (multipart: `file` y `alt` opcional). */
export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return fail('No llegó ninguna foto', 400);
  }
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return fail('Elegí una foto para subir', 400);
  if (file.size > MAX_IMAGE_BYTES) return fail('La foto pesa demasiado: el máximo es 8 MB.', 400);
  const alt = form.get('alt');

  try {
    const buffer = Buffer.from(await file.arrayBuffer());
    const image = await addImage(getDb(), getImagesDir(), buffer, typeof alt === 'string' ? alt : '');
    return ok(image);
  } catch (error) {
    if (error instanceof ImageValidationError) return fail(error.message, 400);
    console.error('No se pudo guardar la foto', error);
    return fail('No se pudo guardar la foto. Probá de nuevo.', 500);
  }
}
