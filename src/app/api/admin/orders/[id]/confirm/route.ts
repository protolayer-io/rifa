import { NextRequest } from 'next/server';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { confirmTransferOrder, TransferError } from '@/lib/transfers';

export const dynamic = 'force-dynamic';

/** El organizador recibió la transferencia: la reserva queda pagada. */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const { id } = await params;
  try {
    const order = confirmTransferOrder(getDb(), id);
    return order ? ok(order) : fail('Orden no encontrada', 404);
  } catch (error) {
    if (error instanceof TransferError) return fail(error.message, 409);
    throw error;
  }
}
