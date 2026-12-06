import { NextRequest } from 'next/server';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getDb } from '@/lib/db';
import { getStory, saveStory, StoryValidationError } from '@/lib/story';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  return ok(getStory(getDb()));
}

/** Guarda la historia de la causa (beneficiario, texto y frase destacada). */
export async function PUT(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail('Body inválido', 400);
  try {
    return ok(saveStory(getDb(), body));
  } catch (error) {
    if (error instanceof StoryValidationError) return fail(error.message, 400);
    throw error;
  }
}
