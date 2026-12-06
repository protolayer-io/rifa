import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** Archivo con la clave generada, junto a la base (en Railway, dentro del volumen). */
export const ENCRYPTION_KEY_FILE = '.rifa-encryption-key';

declare global {
  // Compartida entre los bundles de Next (cada ruta tiene su copia del módulo).
  var __rifaEncryptionKey: { path: string; key: string } | undefined;
}

function readKey(file: string): string | null {
  try {
    const key = readFileSync(file, 'utf8').trim();
    return key.length >= 32 ? key : null;
  } catch {
    return null;
  }
}

function createKeyFile(file: string): string {
  const key = randomBytes(32).toString('base64');
  try {
    mkdirSync(dirname(file), { recursive: true });
    // `wx`: si otro proceso la creó primero, se usa la suya.
    writeFileSync(file, `${key}\n`, { mode: 0o600, flag: 'wx' });
    return key;
  } catch (error) {
    const existing = readKey(file);
    if (existing) return existing;
    throw error;
  }
}

/**
 * Clave para cifrar los tokens de Mercado Pago en la base: ENCRYPTION_KEY si
 * el dueño la definió; si no, una generada y guardada junto a la base, así el
 * organizador puede conectar su cuenta sin que el dueño cargue nada.
 */
export function resolveEncryptionKey(configured: string | undefined, databasePath: string): string {
  if (configured) return configured;
  const path = databasePath === ':memory:' ? ':memory:' : join(dirname(databasePath), ENCRYPTION_KEY_FILE);
  const cached = globalThis.__rifaEncryptionKey;
  if (cached?.path === path) return cached.key;
  const key =
    path === ':memory:' ? randomBytes(32).toString('base64') : (readKey(path) ?? createKeyFile(path));
  globalThis.__rifaEncryptionKey = { path, key };
  return key;
}

export function resetEncryptionKeyCache(): void {
  globalThis.__rifaEncryptionKey = undefined;
}
