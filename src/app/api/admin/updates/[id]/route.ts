import { NextRequest } from 'next/server';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { deleteUpdate, UpdateValidationError, updateUpdate } from '@/lib/updates';

export const dynamic = 'force-dynamic';

type Params = { params: Promise<{ id: string }> };

export async function PUT(request: NextRequest, { params }: Params) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail('Body inválido', 400);
  const { id } = await params;
  try {
    const update = updateUpdate(getDb(), id, body);
    return update ? ok(update) : fail('Novedad no encontrada', 404);
  } catch (error) {
    if (error instanceof UpdateValidationError) return fail(error.message, 400);
    throw error;
  }
}

export async function DELETE(request: NextRequest, { params }: Params) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const { id } = await params;
  if (!deleteUpdate(getDb(), id)) return fail('Novedad no encontrada', 404);
  return ok({ deleted: true });
}
