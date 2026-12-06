import { NextRequest } from 'next/server';
import { fail, isSameOrigin, ok, SESSION_COOKIE, sessionCookieOptions, sessionTokenFrom } from '@/lib/api';
import { deleteSession } from '@/lib/auth';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** Cierra la sesión: la borra de la base y vence la cookie. */
export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return fail('Origen no permitido', 403);
  const token = sessionTokenFrom(request);
  if (token) deleteSession(getDb(), token);
  const response = ok({ loggedIn: false });
  response.cookies.set(SESSION_COOKIE, '', { ...sessionCookieOptions(request), maxAge: 0 });
  return response;
}
