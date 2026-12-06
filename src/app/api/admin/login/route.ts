import { NextRequest } from 'next/server';
import { z } from 'zod';
import {
  fail,
  isAdminAuthorized,
  isAdminLocked,
  isSameOrigin,
  LOCKED_MESSAGE,
  ok,
  recordAdminFailure,
  SESSION_COOKIE,
  sessionCookieOptions,
} from '@/lib/api';
import { authenticate, createSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

const bodySchema = z.union([
  z.object({ email: z.string().trim().max(200), password: z.string().max(200) }),
  z.object({ adminKey: z.string().max(500) }),
]);

/** Inicia sesión con email y contraseña, o con la clave de emergencia ADMIN_KEY. */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return fail('Origen no permitido', 403);
  if (isAdminLocked(request)) return fail(LOCKED_MESSAGE, 429);

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail('Body inválido', 400);
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return fail('Completá el email y la contraseña', 400);

  const db = getDb();
  let userId: number | null;
  if ('adminKey' in parsed.data) {
    const keyRequest = new Request(request.url, {
      headers: { authorization: `Bearer ${parsed.data.adminKey}` },
    });
    if (!isAdminAuthorized(keyRequest)) {
      recordAdminFailure(request);
      return fail('La clave no es correcta', 401);
    }
    userId = null;
  } else {
    const user = await authenticate(db, parsed.data.email, parsed.data.password);
    if (!user) {
      recordAdminFailure(request);
      return fail('El email o la contraseña no son correctos', 401);
    }
    userId = user.id;
  }

  const response = ok({ loggedIn: true });
  response.cookies.set(SESSION_COOKIE, createSession(db, userId), sessionCookieOptions(request));
  return response;
}
