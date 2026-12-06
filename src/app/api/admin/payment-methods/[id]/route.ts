import { NextRequest } from 'next/server';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { deletePaymentMethod, PaymentMethodValidationError, updatePaymentMethod } from '@/lib/payment-methods';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: NextRequest, { params }: Params) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail('Body inválido', 400);
  const { id } = await params;
  try {
    const method = updatePaymentMethod(getDb(), id, body);
    return method ? ok(method) : fail('Medio no encontrado', 404);
  } catch (error) {
    if (error instanceof PaymentMethodValidationError) return fail(error.message, 400);
    throw error;
  }
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const { id } = await params;
  if (!deletePaymentMethod(getDb(), id)) return fail('Medio no encontrado', 404);
  return ok({ deleted: true });
}
