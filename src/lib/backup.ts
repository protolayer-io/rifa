import { mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import type { Db } from './db';

const BACKUP_RE = /^rifa-\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}Z\.db$/;

/** `rifa-2026-12-06T10-00-00Z.db`: se ordena alfabéticamente por fecha. */
export function backupFileName(now: Date): string {
  return `rifa-${now.toISOString().replace(/\.\d{3}Z$/, 'Z').replace(/:/g, '-')}.db`;
}

/**
 * Copia consistente de la base con la API de backup de SQLite: funciona
 * aunque haya escrituras en curso, a diferencia de copiar el archivo.
 */
export async function createBackup(db: Db, dir: string, now: Date = new Date()): Promise<string> {
  mkdirSync(dir, { recursive: true });
  const path = join(dir, backupFileName(now));
  await db.backup(path);
  return path;
}

/** Borra las copias más viejas y conserva las `keep` más recientes. */
export function pruneBackups(dir: string, keep: number): number {
  let files: string[];
  try {
    files = readdirSync(dir);
  } catch {
    return 0;
  }
  const backups = files.filter((f) => BACKUP_RE.test(f)).sort();
  const toRemove = backups.slice(0, Math.max(0, backups.length - keep));
  for (const file of toRemove) rmSync(join(dir, file));
  return toRemove.length;
}
