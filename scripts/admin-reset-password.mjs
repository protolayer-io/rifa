#!/usr/bin/env node
/**
 * Crea o resetea la cuenta del organizador y cierra sus sesiones.
 *
 *   npm run admin:reset-password -- organizador@example.com
 *   npm run admin:reset-password -- organizador@example.com "nueva contraseña"
 *
 * Sin contraseña, genera una al azar y la muestra. Usa DATABASE_PATH (por
 * defecto ./data/rifa.db). En Railway: `railway ssh` y correrlo ahí.
 *
 * El formato del hash es el de src/lib/password.ts: si se cambia allá,
 * cambiarlo acá (lo verifica src/lib/__tests__/admin-reset-password.test.ts).
 */
import Database from 'better-sqlite3';
import { randomBytes, scryptSync } from 'node:crypto';
import { existsSync } from 'node:fs';

const MIN_PASSWORD_LENGTH = 10;
const [N, R, P, KEY_LENGTH] = [16_384, 8, 1, 64];

function hashPassword(password) {
  const salt = randomBytes(16);
  const key = scryptSync(password, salt, KEY_LENGTH, { N, r: R, p: P });
  return ['scrypt', N, R, P, salt.toString('base64'), key.toString('base64')].join('$');
}

function fail(message) {
  console.error(`✗ ${message}`);
  process.exit(1);
}

const [emailArg, passwordArg] = process.argv.slice(2);
const email = emailArg?.trim().toLowerCase();
if (!email || !email.includes('@')) {
  fail('Uso: npm run admin:reset-password -- <email> [contraseña]');
}
const password = passwordArg ?? randomBytes(12).toString('base64url');
if (password.length < MIN_PASSWORD_LENGTH) {
  fail(`La contraseña tiene que tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`);
}

const databasePath = process.env.DATABASE_PATH || './data/rifa.db';
if (!existsSync(databasePath)) {
  fail(`No existe la base en ${databasePath}. Revisá DATABASE_PATH.`);
}
const db = new Database(databasePath);
const hasTable = db
  .prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'admin_users'")
  .get();
if (!hasTable) fail('La base no tiene la tabla de usuarios: arrancá el sitio una vez y reintentá.');

const now = new Date().toISOString();
db.transaction(() => {
  // Un solo organizador: si existe, se le cambia el email y la contraseña.
  const existing = db.prepare('SELECT id FROM admin_users ORDER BY id LIMIT 1').get();
  if (existing) {
    db.prepare('UPDATE admin_users SET email = ?, password_hash = ? WHERE id = ?').run(
      email,
      hashPassword(password),
      existing.id,
    );
    db.prepare('DELETE FROM sessions WHERE user_id = ?').run(existing.id);
  } else {
    db.prepare('INSERT INTO admin_users (email, password_hash, created_at) VALUES (?, ?, ?)').run(
      email,
      hashPassword(password),
      now,
    );
  }
})();
db.close();

console.log(`✓ Organizador: ${email}`);
if (!passwordArg) console.log(`  Contraseña nueva: ${password}`);
console.log('  Las sesiones abiertas se cerraron.');
