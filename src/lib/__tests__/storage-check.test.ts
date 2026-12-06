import { describe, expect, test } from 'vitest';
import { checkDatabaseStorage } from '../storage-check';

const RAILWAY = { RAILWAY_ENVIRONMENT_NAME: 'production' };

describe('checkDatabaseStorage', () => {
  test('fuera de Railway no opina', () => {
    expect(checkDatabaseStorage('./data/rifa.db', {})).toEqual({ ok: true, warning: null });
  });

  test('en Railway sin volumen avisa que se pierden los datos', () => {
    const result = checkDatabaseStorage('./data/rifa.db', RAILWAY);
    expect(result.ok).toBe(false);
    expect(result.warning).toMatch(/no tiene un volumen/);
  });

  test('en Railway con la base dentro del volumen está bien', () => {
    const env = { ...RAILWAY, RAILWAY_VOLUME_MOUNT_PATH: '/data' };
    expect(checkDatabaseStorage('/data/rifa.db', env)).toEqual({ ok: true, warning: null });
  });

  test('en Railway con la base fuera del volumen avisa con la ruta correcta', () => {
    const env = { ...RAILWAY, RAILWAY_VOLUME_MOUNT_PATH: '/data' };
    const result = checkDatabaseStorage('./data/rifa.db', env);
    expect(result.ok).toBe(false);
    expect(result.warning).toMatch(/DATABASE_PATH=\/data\/rifa\.db/);
  });

  test('no confunde un prefijo parecido con el volumen', () => {
    const env = { ...RAILWAY, RAILWAY_VOLUME_MOUNT_PATH: '/data' };
    expect(checkDatabaseStorage('/database/rifa.db', env).ok).toBe(false);
  });
});
