import { dirname, join, resolve } from 'node:path';
import { createBackup, pruneBackups } from './backup';
import { getConfig } from './config';
import { getDb } from './db';

const DAY_MS = 24 * 60 * 60_000;
const BACKUPS_TO_KEEP = 7;

declare global {
  var __rifaBackups: NodeJS.Timeout | undefined;
}

/** Carpeta `backups/` junto a la base (en Railway, dentro del volumen). */
export function backupDirFor(databasePath: string): string {
  return join(dirname(resolve(databasePath)), 'backups');
}

/** Copia diaria de la base, conservando las últimas 7. */
export function startDailyBackups(): void {
  if (globalThis.__rifaBackups) return;
  const { databasePath } = getConfig();
  if (databasePath === ':memory:') return;
  const dir = backupDirFor(databasePath);

  const tick = async () => {
    try {
      await createBackup(getDb(), dir);
      pruneBackups(dir, BACKUPS_TO_KEEP);
    } catch (error) {
      console.error('Copia de seguridad diaria falló', error);
    }
  };

  globalThis.__rifaBackups = setInterval(tick, DAY_MS);
  globalThis.__rifaBackups.unref();
}
