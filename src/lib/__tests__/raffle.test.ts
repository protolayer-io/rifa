import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createDb, type Db } from '../db';

const holder: { db: Db } = { db: createDb(':memory:') };
vi.mock('../db', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../db')>()),
  getDb: () => holder.db,
}));

const { resetConfigCache } = await import('../config');
const { getCurrentRaffle, getPublishedRaffle, DEFAULT_RAFFLE_NAME, currentRaffleName } =
  await import('../raffle');
const { invalidateSettingsCache, saveRaffleSettings, setPublished } = await import('../settings');

const ENV_KEYS = ['RAFFLE_NAME', 'RAFFLE_TOTAL_NUMBERS', 'MP_ACCESS_TOKEN'];

beforeEach(() => {
  for (const key of ENV_KEYS) delete process.env[key];
  resetConfigCache();
  holder.db = createDb(':memory:');
  invalidateSettingsCache();
});

describe('getCurrentRaffle', () => {
  test('un sitio nuevo no tiene rifa configurada', () => {
    expect(getCurrentRaffle()).toBeNull();
    expect(getPublishedRaffle()).toBeNull();
    expect(currentRaffleName()).toBe(DEFAULT_RAFFLE_NAME);
  });

  test('un deploy con variables RAFFLE_* queda configurado y publicado', () => {
    process.env.RAFFLE_NAME = 'Rifa de Variables';
    process.env.RAFFLE_TOTAL_NUMBERS = '50';
    resetConfigCache();

    expect(getPublishedRaffle()).toMatchObject({ raffleName: 'Rifa de Variables', totalNumbers: 50 });
    expect(currentRaffleName()).toBe('Rifa de Variables');
  });

  test('una rifa guardada pero sin publicar no es la publicada', () => {
    saveRaffleSettings(holder.db, {
      raffleName: 'Rifa Nueva',
      pricePerNumberArs: 500,
      startNumber: 1,
      totalNumbers: 10,
    });
    expect(getCurrentRaffle()?.raffleName).toBe('Rifa Nueva');
    expect(getPublishedRaffle()).toBeNull();

    setPublished(holder.db, true);
    expect(getPublishedRaffle()?.raffleName).toBe('Rifa Nueva');
  });

  test('un cambio de precio se ve en el siguiente pedido sin reiniciar', () => {
    const base = { raffleName: 'Rifa', startNumber: 1, totalNumbers: 10 };
    saveRaffleSettings(holder.db, { ...base, pricePerNumberArs: 500 });
    expect(getCurrentRaffle()?.unitPriceCents).toBe(50_000);

    saveRaffleSettings(holder.db, { ...base, pricePerNumberArs: 800 });
    expect(getCurrentRaffle()?.unitPriceCents).toBe(80_000);
  });
});
