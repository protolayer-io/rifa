import { getDb } from './db';
import { isMercadoPagoReady } from './mp-connection';
import { getSetupProgress, type SetupProgress } from './setup';

/** Progreso del asistente con los datos del servidor. */
export function getCurrentSetupProgress(): SetupProgress {
  return getSetupProgress(getDb(), { hasMercadoPago: isMercadoPagoReady() });
}
