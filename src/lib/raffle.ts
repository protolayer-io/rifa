import { getConfig } from './config';
import { getDb } from './db';
import { getCachedRaffleSettings, type RaffleSettings, seedLegacySettings } from './settings';

export const DEFAULT_RAFFLE_NAME = 'Rifa Solidaria';

/**
 * Configuración de la rifa (o null si el organizador todavía no la cargó).
 * La primera vez, si la base está vacía y el deploy se configuraba con
 * variables `RAFFLE_*`, las copia a la base.
 */
export function getCurrentRaffle(): RaffleSettings | null {
  const db = getDb();
  const settings = getCachedRaffleSettings(db);
  if (settings) return settings;
  const config = getConfig();
  const seeded = seedLegacySettings(
    db,
    {
      raffleName: config.raffleName,
      pricePerNumberArs: config.pricePerNumberArs,
      startNumber: config.startNumber,
      totalNumbers: config.totalNumbers,
      reservationMinutes: config.reservationMinutes,
      maxNumbersPerOrder: config.maxNumbersPerOrder,
    },
    process.env,
  );
  return seeded ? getCachedRaffleSettings(db) : null;
}

/** La rifa solo si está abierta a la venta. */
export function getPublishedRaffle(): RaffleSettings | null {
  const raffle = getCurrentRaffle();
  return raffle?.publishedAt ? raffle : null;
}

export function currentRaffleName(): string {
  return getCurrentRaffle()?.raffleName ?? DEFAULT_RAFFLE_NAME;
}
