import { NextRequest } from 'next/server';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { addPaymentMethod, listPaymentMethods, PaymentMethodValidationError } from '@/lib/payment-methods';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  return ok(listPaymentMethods(getDb()));
}

/** Agrega un medio de pago a "Otras formas de ayudar". */
export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail('Body inválido', 400);
  try {
    return ok(addPaymentMethod(getDb(), body));
  } catch (error) {
    if (error instanceof PaymentMethodValidationError) return fail(error.message, 400);
    throw error;
  }
}
