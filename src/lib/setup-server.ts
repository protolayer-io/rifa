import { getConfig } from './config';
import { getDb } from './db';
import { getSetupProgress, type SetupProgress } from './setup';

/** Progreso del asistente con los datos del servidor. */
export function getCurrentSetupProgress(): SetupProgress {
  return getSetupProgress(getDb(), { hasMercadoPago: Boolean(getConfig().mpAccessToken) });
}
