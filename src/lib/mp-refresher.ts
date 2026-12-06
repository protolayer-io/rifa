import { getConfig } from './config';
import { getDb } from './db';
import { getMpOAuthApp } from './mp-connection';
import { refreshMpAccountIfNeeded } from './mp-oauth';

const FIRST_CHECK_MS = 60_000;
const DAY_MS = 24 * 60 * 60_000;

declare global {
  var __rifaMpRefresher: NodeJS.Timeout | undefined;
}

/**
 * Una vez por día renueva el token de Mercado Pago si le faltan menos de 30
 * días (dura 180). Si falla, el panel pide volver a conectar.
 */
export function startMpTokenRefresher(): void {
  if (globalThis.__rifaMpRefresher) return;

  const tick = async () => {
    const app = getMpOAuthApp();
    const { encryptionKey } = getConfig();
    if (!app || !encryptionKey) return;
    try {
      const result = await refreshMpAccountIfNeeded(getDb(), app, encryptionKey);
      if (result === 'failed') {
        console.error('No se pudo renovar el token de Mercado Pago: hay que volver a conectar.');
      }
    } catch (error) {
      console.error('Renovación del token de Mercado Pago falló', error);
    }
  };

  setTimeout(tick, FIRST_CHECK_MS).unref();
  globalThis.__rifaMpRefresher = setInterval(tick, DAY_MS);
  globalThis.__rifaMpRefresher.unref();
}
