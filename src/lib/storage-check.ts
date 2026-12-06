import { isAbsolute, relative, resolve } from 'node:path';

export interface StorageCheck {
  ok: boolean;
  warning: string | null;
}

type Env = Record<string, string | undefined>;

const RAILWAY_MARKERS = ['RAILWAY_ENVIRONMENT_NAME', 'RAILWAY_ENVIRONMENT_ID', 'RAILWAY_ENVIRONMENT'];

function isInside(child: string, parent: string): boolean {
  const rel = relative(resolve(parent), resolve(child));
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

/**
 * En Railway el disco del contenedor se borra en cada deploy: la base SQLite
 * tiene que vivir en un volumen o se pierden todas las ventas. Railway inyecta
 * RAILWAY_VOLUME_MOUNT_PATH cuando el servicio tiene un volumen montado.
 */
export function checkDatabaseStorage(databasePath: string, env: Env): StorageCheck {
  const onRailway = RAILWAY_MARKERS.some((key) => Boolean(env[key]));
  if (!onRailway) return { ok: true, warning: null };

  const mountPath = env.RAILWAY_VOLUME_MOUNT_PATH;
  if (!mountPath) {
    return {
      ok: false,
      warning:
        'El servicio de Railway no tiene un volumen: la base se borra en cada deploy. ' +
        'Agregá un volumen montado en /data y definí DATABASE_PATH=/data/rifa.db.',
    };
  }
  if (!isInside(databasePath, mountPath)) {
    const suggested = `${mountPath.replace(/\/+$/, '')}/rifa.db`;
    return {
      ok: false,
      warning:
        `La base (${databasePath}) está fuera del volumen montado en ${mountPath}: ` +
        `se borra en cada deploy. Definí DATABASE_PATH=${suggested}.`,
    };
  }
  return { ok: true, warning: null };
}
