import { NextRequest } from 'next/server';
import { z } from 'zod';
import {
  fail,
  ok,
  recordAdminFailure,
  requireAdmin,
  SESSION_COOKIE,
  sessionCookieOptions,
  sessionTokenFrom,
} from '@/lib/api';
import { authenticate, createSession, getSession, setAdminPassword } from '@/lib/auth';
import { MIN_PASSWORD_LENGTH } from '@/lib/auth-rules';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

const bodySchema = z
  .object({
    currentPassword: z.string().max(200),
    newPassword: z
      .string()
      .min(MIN_PASSWORD_LENGTH, `La contraseña nueva tiene que tener al menos ${MIN_PASSWORD_LENGTH} caracteres`)
      .max(200),
    newPasswordConfirm: z.string(),
  })
  .refine((d) => d.newPassword === d.newPasswordConfirm, {
    message: 'Las contraseñas nuevas no coinciden',
  });

/** Cambia la contraseña del organizador; cierra las demás sesiones. */
export async function POST(request: NextRequest) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const db = getDb();
  const token = sessionTokenFrom(request);
  const session = token ? getSession(db, token) : null;
  if (!session?.userId || !session.email) {
    return fail('Entraste con la clave del dueño: no hay contraseña de organizador para cambiar.', 409);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail('Body inválido', 400);
  }
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Datos inválidos', 400);

  if (!(await authenticate(db, session.email, parsed.data.currentPassword))) {
    recordAdminFailure(request);
    return fail('La contraseña actual no es correcta', 401);
  }
  await setAdminPassword(db, session.email, parsed.data.newPassword);

  // setAdminPassword cierra todas las sesiones: se abre una nueva para seguir acá.
  const response = ok({ changed: true });
  response.cookies.set(SESSION_COOKIE, createSession(db, session.userId), sessionCookieOptions(request));
  return response;
}
