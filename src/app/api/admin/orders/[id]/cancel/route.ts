import { NextRequest } from 'next/server';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { cancelOrder } from '@/lib/orders';

export const dynamic = 'force-dynamic';

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  const { id } = await params;
  try {
    const order = cancelOrder(getDb(), id);
    if (!order) return fail('Orden no encontrada', 404);
    return ok(order);
  } catch (error) {
    return fail(error instanceof Error ? error.message : 'No se pudo cancelar', 409);
  }
}
