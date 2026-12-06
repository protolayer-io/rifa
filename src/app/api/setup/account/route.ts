import { NextRequest } from 'next/server';
import { fail, isSameOrigin, ok, SESSION_COOKIE, sessionCookieOptions } from '@/lib/api';
import { AdminExistsError, createAdminUser, createSession, hasAdminUser } from '@/lib/auth';
import { getClientIp } from '@/lib/client-ip';
import { getConfig } from '@/lib/config';
import { getDb } from '@/lib/db';
import { isOverLimit, isRateLimited } from '@/lib/rate-limit';
import { accountInputSchema, isValidSetupCode } from '@/lib/setup';

export const dynamic = 'force-dynamic';

const MAX_FAILED_CODES = 10;
const FAILED_CODES_WINDOW_MS = 15 * 60_000;
const ACCOUNT_EXISTS =
  'La cuenta del organizador ya fue creada. Si sos vos, ingresá con tu email y contraseña.';

/** Paso 1 del asistente: con el código del dueño, crea la cuenta e inicia sesión. */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return fail('Origen no permitido', 403);
  const config = getConfig();
  if (!config.setupCode) {
    return fail(
      'El dueño del sitio todavía no configuró el código de acceso (SETUP_CODE).',
      503,
    );
  }
  const ip = getClientIp(request.headers, config.trustedProxyHops) ?? 'desconocida';
  const failKey = `setup-fail:${ip}`;
  if (isOverLimit(failKey, MAX_FAILED_CODES, FAILED_CODES_WINDOW_MS)) {
    return fail('Demasiados intentos con un código incorrecto. Esperá 15 minutos.', 429);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return fail('Body inválido', 400);
  }
  const parsed = accountInputSchema.safeParse(body);
  if (!parsed.success) return fail(parsed.error.issues[0]?.message ?? 'Datos inválidos', 400);

  if (!isValidSetupCode(parsed.data.code, config.setupCode)) {
    isRateLimited(failKey, MAX_FAILED_CODES, FAILED_CODES_WINDOW_MS);
    return fail('El código de acceso no es correcto. Revisalo y probá de nuevo.', 401);
  }

  const db = getDb();
  if (hasAdminUser(db)) return fail(ACCOUNT_EXISTS, 409);
  let userId: number;
  try {
    userId = (await createAdminUser(db, parsed.data.email, parsed.data.password)).id;
  } catch (error) {
    if (error instanceof AdminExistsError) return fail(ACCOUNT_EXISTS, 409);
    throw error;
  }

  const response = ok({ created: true }, { status: 201 });
  response.cookies.set(SESSION_COOKIE, createSession(db, userId), sessionCookieOptions(request));
  return response;
}
