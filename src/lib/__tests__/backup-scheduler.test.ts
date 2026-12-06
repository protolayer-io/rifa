import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const createBackup = vi.fn();
const pruneBackups = vi.fn();
const config = { databasePath: '/data/rifa.db' };

vi.mock('../config', () => ({ getConfig: () => config }));
vi.mock('../db', () => ({ getDb: () => ({}) }));
vi.mock('../backup', () => ({
  createBackup: (...args: unknown[]) => createBackup(...args),
  pruneBackups: (...args: unknown[]) => pruneBackups(...args),
}));

const { backupDirFor, startDailyBackups } = await import('../backup-scheduler');

const DAY = 24 * 60 * 60_000;

beforeEach(() => {
  vi.useFakeTimers();
  createBackup.mockReset().mockResolvedValue('/data/backups/x.db');
  pruneBackups.mockReset().mockReturnValue(0);
  config.databasePath = '/data/rifa.db';
  clearInterval(globalThis.__rifaBackups);
  globalThis.__rifaBackups = undefined;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  clearInterval(globalThis.__rifaBackups);
  globalThis.__rifaBackups = undefined;
  vi.useRealTimers();
});

describe('startDailyBackups', () => {
  test('hace una copia por día en la carpeta backups junto a la base y conserva 7', async () => {
    startDailyBackups();

    await vi.advanceTimersByTimeAsync(DAY);
    expect(createBackup).toHaveBeenCalledTimes(1);
    expect(createBackup.mock.calls[0][1]).toBe('/data/backups');
    expect(pruneBackups).toHaveBeenCalledWith('/data/backups', 7);

    await vi.advanceTimersByTimeAsync(DAY);
    expect(createBackup).toHaveBeenCalledTimes(2);
  });

  test('no corre con una base en memoria', async () => {
    config.databasePath = ':memory:';
    startDailyBackups();
    await vi.advanceTimersByTimeAsync(DAY);
    expect(createBackup).not.toHaveBeenCalled();
  });

  test('no se programa dos veces', async () => {
    startDailyBackups();
    startDailyBackups();
    await vi.advanceTimersByTimeAsync(DAY);
    expect(createBackup).toHaveBeenCalledTimes(1);
  });

  test('un error en la copia se loguea y no corta las siguientes', async () => {
    createBackup.mockRejectedValueOnce(new Error('disco lleno'));
    startDailyBackups();
    await vi.advanceTimersByTimeAsync(DAY * 2);
    expect(console.error).toHaveBeenCalled();
    expect(createBackup).toHaveBeenCalledTimes(2);
  });
});

describe('backupDirFor', () => {
  test('carpeta backups al lado de la base', () => {
    expect(backupDirFor('/data/rifa.db')).toBe('/data/backups');
  });
});
