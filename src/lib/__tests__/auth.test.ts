import { beforeEach, describe, expect, test } from 'vitest';
import {
  AdminExistsError,
  authenticate,
  createAdminUser,
  createSession,
  deleteSession,
  getSession,
  hasAdminUser,
  setAdminPassword,
  SESSION_DAYS,
} from '../auth';
import { createDb, type Db } from '../db';

let db: Db;
beforeEach(() => {
  db = createDb(':memory:');
});

describe('organizador', () => {
  test('crea el organizador y lo autentica por email (sin importar mayúsculas)', async () => {
    expect(hasAdminUser(db)).toBe(false);
    await createAdminUser(db, 'Org@Example.com', 'clave-segura-123');
    expect(hasAdminUser(db)).toBe(true);
    expect(await authenticate(db, 'org@example.com', 'clave-segura-123')).toMatchObject({
      email: 'org@example.com',
    });
    expect(await authenticate(db, 'org@example.com', 'incorrecta')).toBeNull();
    expect(await authenticate(db, 'otro@example.com', 'clave-segura-123')).toBeNull();
  });

  test('solo puede haber un organizador', async () => {
    await createAdminUser(db, 'a@example.com', 'clave-segura-123');
    await expect(createAdminUser(db, 'b@example.com', 'clave-segura-123')).rejects.toThrow(
      AdminExistsError,
    );
  });

  test('cambiar la contraseña cierra las sesiones abiertas', async () => {
    const user = await createAdminUser(db, 'a@example.com', 'clave-segura-123');
    const token = createSession(db, user.id);
    await setAdminPassword(db, 'a@example.com', 'clave-nueva-456');
    expect(getSession(db, token)).toBeNull();
    expect(await authenticate(db, 'a@example.com', 'clave-nueva-456')).not.toBeNull();
  });
});

describe('sesiones', () => {
  test('una sesión válida devuelve el organizador', async () => {
    const user = await createAdminUser(db, 'a@example.com', 'clave-segura-123');
    const token = createSession(db, user.id);
    expect(getSession(db, token)).toMatchObject({ userId: user.id, email: 'a@example.com' });
  });

  test('la sesión del dueño (clave de emergencia) no tiene organizador', () => {
    const token = createSession(db, null);
    expect(getSession(db, token)).toMatchObject({ userId: null, email: null });
  });

  test(`vence a los ${SESSION_DAYS} días`, () => {
    const start = new Date('2026-12-01T00:00:00Z');
    const token = createSession(db, null, start);
    const almost = new Date(start.getTime() + SESSION_DAYS * 86_400_000 - 1000);
    const after = new Date(start.getTime() + SESSION_DAYS * 86_400_000 + 1000);
    expect(getSession(db, token, almost)).not.toBeNull();
    expect(getSession(db, token, after)).toBeNull();
  });

  test('cerrar sesión la invalida', () => {
    const token = createSession(db, null);
    deleteSession(db, token);
    expect(getSession(db, token)).toBeNull();
  });

  test('la base no guarda el token, solo su hash', () => {
    const token = createSession(db, null);
    const rows = db.prepare('SELECT * FROM sessions').all();
    expect(JSON.stringify(rows)).not.toContain(token);
  });

  test('un token inventado no sirve', () => {
    expect(getSession(db, 'inventado')).toBeNull();
    expect(getSession(db, '')).toBeNull();
  });
});
