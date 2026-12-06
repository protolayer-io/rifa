import { NextRequest } from 'next/server';
import { z } from 'zod';
import { fail, ok, requireAdmin } from '@/lib/api';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { getEncryptionKey } from '@/lib/mp-connection';
import { connectWithAccessToken, InvalidAccessTokenError, normalizeAccessToken } from '@/lib/mp-manual';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({ accessToken: z.string().max(500) });

/** Conecta la cuenta del organizador con su propio Access Token. */
export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail('Body inválido', 400);
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return fail('Datos inválidos', 400);

  let token: string;
  try {
    token = normalizeAccessToken(parsed.data.accessToken);
  } catch (error) {
    return fail((error as Error).message, 400);
  }

  try {
    const profile = await connectWithAccessToken(
      getDb(),
      token,
      getEncryptionKey(),
      fetch,
      getConfig().mpApiBaseUrl,
    );
    return ok(profile);
  } catch (error) {
    if (error instanceof InvalidAccessTokenError) return fail(error.message, 422);
    console.error('Conexión con credenciales de Mercado Pago falló', error);
    return fail((error as Error).message, 502);
  }
}
