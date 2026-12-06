import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { authenticate, createAdminUser, createSession, getSession } from '../auth';
import { createDb } from '../db';

const SCRIPT = join(process.cwd(), 'scripts/admin-reset-password.mjs');
let dir: string;
let dbPath: string;

function run(...args: string[]): string {
  return execFileSync('node', [SCRIPT, ...args], {
    env: { ...process.env, DATABASE_PATH: dbPath },
    encoding: 'utf8',
  });
}

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'rifa-reset-'));
  dbPath = join(dir, 'rifa.db');
  createDb(dbPath).close();
});

afterEach(() => rmSync(dir, { recursive: true, force: true }));

describe('npm run admin:reset-password', () => {
  test('crea el organizador si no existe, con un hash que el sitio acepta', async () => {
    run('org@example.com', 'clave-del-script-1');
    const db = createDb(dbPath);
    expect(await authenticate(db, 'org@example.com', 'clave-del-script-1')).not.toBeNull();
    db.close();
  });

  test('resetea la contraseña, cierra las sesiones y genera una si no se pasa', async () => {
    const db = createDb(dbPath);
    const user = await createAdminUser(db, 'org@example.com', 'clave-vieja-123');
    const token = createSession(db, user.id);
    db.close();

    const out = run('org@example.com');
    const password = out.match(/Contraseña nueva: (\S+)/)?.[1] ?? '';

    const after = createDb(dbPath);
    expect(getSession(after, token)).toBeNull();
    expect(await authenticate(after, 'org@example.com', password)).not.toBeNull();
    expect(await authenticate(after, 'org@example.com', 'clave-vieja-123')).toBeNull();
    after.close();
  });

  test('rechaza una contraseña corta', () => {
    expect(() => run('org@example.com', 'corta')).toThrow();
  });
});
