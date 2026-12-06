import { NextRequest } from 'next/server';
import { getImagesDir, readImageFile } from '@/lib/images';

export const dynamic = 'force-dynamic';

/**
 * Foto pública de la causa. `?v=og` devuelve la versión para la vista previa
 * al compartir. Los ids son UUID que no se reusan: se pueden cachear siempre.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const variant = request.nextUrl.searchParams.get('v') === 'og' ? 'og' : 'main';
  const file = readImageFile(getImagesDir(), id, variant);
  if (!file) return new Response('No encontrada', { status: 404 });
  return new Response(new Uint8Array(file), {
    headers: {
      'Content-Type': variant === 'og' ? 'image/jpeg' : 'image/webp',
      'Cache-Control': 'public, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
