import { NextRequest } from 'next/server';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { getTransferSettings, saveTransferSettings, TransferError } from '@/lib/transfers';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  return ok(getTransferSettings(getDb()));
}

/** Activar las reservas por transferencia, cuánto duran y el WhatsApp del comprobante. */
export async function PUT(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail('Body inválido', 400);
  try {
    return ok(saveTransferSettings(getDb(), body));
  } catch (error) {
    if (error instanceof TransferError) return fail(error.message, 400);
    throw error;
  }
}
