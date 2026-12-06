import { createHash, randomBytes } from 'node:crypto';
import type { Db } from './db';
import { hashPassword, verifyPassword } from './password';

export const SESSION_COOKIE = 'rifa_session';
export const SESSION_DAYS = 7;
const SESSION_MS = SESSION_DAYS * 24 * 60 * 60_000;
export { MIN_PASSWORD_LENGTH } from './auth-rules';

export interface AdminUser {
  id: number;
  email: string;
}

export interface Session {
  userId: number | null;
  email: string | null;
  expiresAt: string;
}

/** Por ahora el sitio tiene un solo organizador. */
export class AdminExistsError extends Error {
  constructor() {
    super('Ya hay un organizador registrado');
    this.name = 'AdminExistsError';
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function hasAdminUser(db: Db): boolean {
  return Boolean(db.prepare('SELECT 1 FROM admin_users LIMIT 1').get());
}

export async function createAdminUser(
  db: Db,
  email: string,
  password: string,
  now: Date = new Date(),
): Promise<AdminUser> {
  const hash = await hashPassword(password);
  const insert = db.transaction(() => {
    if (hasAdminUser(db)) throw new AdminExistsError();
    const result = db
      .prepare('INSERT INTO admin_users (email, password_hash, created_at) VALUES (?, ?, ?)')
      .run(normalizeEmail(email), hash, now.toISOString());
    return { id: Number(result.lastInsertRowid), email: normalizeEmail(email) };
  });
  return insert();
}

/** Cambia la contraseña y cierra todas las sesiones del organizador. */
export async function setAdminPassword(db: Db, email: string, password: string): Promise<boolean> {
  const hash = await hashPassword(password);
  const update = db.transaction(() => {
    const user = db
      .prepare('SELECT id FROM admin_users WHERE email = ?')
      .get(normalizeEmail(email)) as { id: number } | undefined;
    if (!user) return false;
    db.prepare('UPDATE admin_users SET password_hash = ? WHERE id = ?').run(hash, user.id);
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(user.id);
    return true;
  });
  return update();
}

export async function authenticate(
  db: Db,
  email: string,
  password: string,
): Promise<AdminUser | null> {
  const row = db
    .prepare('SELECT id, email, password_hash FROM admin_users WHERE email = ?')
    .get(normalizeEmail(email)) as { id: number; email: string; password_hash: string } | undefined;
  if (!row) {
    // Mismo tiempo de respuesta exista o no el email.
    await verifyPassword(password, DUMMY_HASH);
    return null;
  }
  return (await verifyPassword(password, row.password_hash))
    ? { id: row.id, email: row.email }
    : null;
}

const DUMMY_HASH =
  'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA==$' + Buffer.alloc(64).toString('base64');

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * Abre una sesión y devuelve el token para la cookie. En la base solo queda
 * su hash: quien lea la base (o una copia de seguridad) no puede usarla.
 * `userId` null = el dueño entró con la clave de emergencia ADMIN_KEY.
 */
export function createSession(db: Db, userId: number | null, now: Date = new Date()): string {
  const token = randomBytes(32).toString('base64url');
  db.prepare(
    'INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
  ).run(hashToken(token), userId, now.toISOString(), new Date(now.getTime() + SESSION_MS).toISOString());
  db.prepare('DELETE FROM sessions WHERE expires_at < ?').run(now.toISOString());
  return token;
}

export function getSession(db: Db, token: string, now: Date = new Date()): Session | null {
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT s.user_id, s.expires_at, u.email FROM sessions s
       LEFT JOIN admin_users u ON u.id = s.user_id WHERE s.id = ?`,
    )
    .get(hashToken(token)) as
    | { user_id: number | null; expires_at: string; email: string | null }
    | undefined;
  if (!row || row.expires_at <= now.toISOString()) return null;
  return { userId: row.user_id, email: row.email, expiresAt: row.expires_at };
}

export function deleteSession(db: Db, token: string): void {
  db.prepare('DELETE FROM sessions WHERE id = ?').run(hashToken(token));
}

/** Lee la cookie de sesión de un header `Cookie`. */
export function sessionTokenFromCookieHeader(header: string | null): string | null {
  if (!header) return null;
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === SESSION_COOKIE) return decodeURIComponent(rest.join('='));
  }
  return null;
}
