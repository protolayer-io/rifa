import { cookies } from 'next/headers';
import { getSession, SESSION_COOKIE, type Session } from './auth';
import { getDb } from './db';

/** Sesión del panel en Server Components (lee la cookie del request). */
export async function getAdminSession(): Promise<Session | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? getSession(getDb(), token) : null;
}
