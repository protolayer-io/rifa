import { NextRequest } from 'next/server';
import { fail, isAdminAuthorized, ok } from '@/lib/api';
import { getDb } from '@/lib/db';
import { cancelOrder } from '@/lib/orders';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  if (!isAdminAuthorized(request)) return fail('No autorizado', 401);

  const { id } = await params;
  try {
    const order = cancelOrder(getDb(), id);
    if (!order) return fail('Orden no encontrada', 404);
    return ok(order);
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'No se pudo cancelar', 409);
  }
}
