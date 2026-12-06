import { mkdtempSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, test } from 'vitest';
import { ENCRYPTION_KEY_FILE, resetEncryptionKeyCache, resolveEncryptionKey } from '../encryption-key';

beforeEach(() => resetEncryptionKeyCache());

describe('resolveEncryptionKey', () => {
  test('usa ENCRYPTION_KEY si está definida', () => {
    expect(resolveEncryptionKey('clave-configurada-0123456789abcdef', '/no/existe/rifa.db')).toBe(
      'clave-configurada-0123456789abcdef',
    );
  });

  test('sin ENCRYPTION_KEY genera una clave junto a la base y la reusa', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rifa-key-'));
    const dbPath = join(dir, 'rifa.db');

    const first = resolveEncryptionKey(undefined, dbPath);
    resetEncryptionKeyCache();
    const second = resolveEncryptionKey(undefined, dbPath);

    const file = join(dir, ENCRYPTION_KEY_FILE);
    expect(first.length).toBeGreaterThanOrEqual(32);
    expect(second).toBe(first);
    expect(readFileSync(file, 'utf8').trim()).toBe(first);
    expect(statSync(file).mode & 0o777).toBe(0o600);
  });

  test('crea la carpeta de la base si todavía no existe', () => {
    const dir = join(mkdtempSync(join(tmpdir(), 'rifa-key-')), 'data', 'nueva');
    const key = resolveEncryptionKey(undefined, join(dir, 'rifa.db'));
    expect(readFileSync(join(dir, ENCRYPTION_KEY_FILE), 'utf8').trim()).toBe(key);
  });

  test('lee una clave que ya estaba en el archivo', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rifa-key-'));
    writeFileSync(join(dir, ENCRYPTION_KEY_FILE), 'clave-existente-0123456789abcdef0123\n');
    expect(resolveEncryptionKey(undefined, join(dir, 'rifa.db'))).toBe(
      'clave-existente-0123456789abcdef0123',
    );
  });

  test('con la base en memoria usa una clave del proceso', () => {
    const key = resolveEncryptionKey(undefined, ':memory:');
    expect(resolveEncryptionKey(undefined, ':memory:')).toBe(key);
  });
});
