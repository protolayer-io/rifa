import { NextRequest } from 'next/server';
import { ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { disconnectMpAccount } from '@/lib/mp-oauth';

export const dynamic = 'force-dynamic';

/** Desconecta la cuenta de Mercado Pago: borra los tokens y pausa las ventas. */
export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  disconnectMpAccount(getDb());
  return ok({ connected: false });
}
