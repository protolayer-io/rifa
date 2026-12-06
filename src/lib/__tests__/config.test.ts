import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { getConfig, resetConfigCache } from '../config';

const CONFIG_ENV_KEYS = [
  'RAFFLE_NAME',
  'RAFFLE_TOTAL_NUMBERS',
  'RAFFLE_START_NUMBER',
  'RAFFLE_PRICE_PER_NUMBER',
  'RESERVATION_MINUTES',
  'APP_BASE_URL',
  'ADMIN_KEY',
  'MP_ACCESS_TOKEN',
  'NEXT_PUBLIC_MP_PUBLIC_KEY',
  'MP_WEBHOOK_SECRET',
  'MP_USER_ID',
  'DATABASE_PATH',
  'TRUSTED_PROXY_HOPS',
];

const savedEnv = new Map<string, string | undefined>();

beforeEach(() => {
  resetConfigCache();
  for (const key of CONFIG_ENV_KEYS) {
    savedEnv.set(key, process.env[key]);
    delete process.env[key];
  }
});

afterEach(() => {
  for (const [key, value] of savedEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
  resetConfigCache();
});

describe('getConfig', () => {
  test('aplica valores por defecto cuando el .env está vacío', () => {
    const config = getConfig();
    expect(config.raffleName).toBe('Rifa Solidaria');
    expect(config.totalNumbers).toBe(100);
    expect(config.startNumber).toBe(1);
    expect(config.pricePerNumberArs).toBe(1000);
    expect(config.reservationMinutes).toBe(15);
    expect(config.databasePath).toBe('./data/rifa.db');
    expect(config.mpAccessToken).toBeUndefined();
    expect(config.trustedProxyHops).toBe(1);
  });

  test('TRUSTED_PROXY_HOPS acepta 0 (sin proxy) y rechaza negativos', () => {
    process.env.TRUSTED_PROXY_HOPS = '0';
    expect(getConfig().trustedProxyHops).toBe(0);
    resetConfigCache();
    process.env.TRUSTED_PROXY_HOPS = '-1';
    expect(() => getConfig()).toThrow(/Configuración inválida/);
  });

  test('parsea y convierte los valores del entorno', () => {
    process.env.RAFFLE_NAME = 'Rifa de Prueba';
    process.env.RAFFLE_TOTAL_NUMBERS = '1000';
    process.env.RAFFLE_START_NUMBER = '200';
    process.env.RAFFLE_PRICE_PER_NUMBER = '2500.50';
    process.env.APP_BASE_URL = 'https://rifa.example.com';
    process.env.ADMIN_KEY = 'clave-super-secreta';

    const config = getConfig();

    expect(config.raffleName).toBe('Rifa de Prueba');
    expect(config.totalNumbers).toBe(1000);
    expect(config.startNumber).toBe(200);
    expect(config.pricePerNumberArs).toBe(2500.5);
    expect(config.appBaseUrl).toBe('https://rifa.example.com');
    expect(config.adminKey).toBe('clave-super-secreta');
  });

  test('quita la barra final de APP_BASE_URL', () => {
    process.env.APP_BASE_URL = 'https://rifa.example.com/';
    expect(getConfig().appBaseUrl).toBe('https://rifa.example.com');
  });

  test('quita múltiples barras finales de APP_BASE_URL', () => {
    process.env.APP_BASE_URL = 'https://rifa.example.com//';
    expect(getConfig().appBaseUrl).toBe('https://rifa.example.com');
  });

  test('appBaseUrl queda undefined sin APP_BASE_URL', () => {
    expect(getConfig().appBaseUrl).toBeUndefined();
  });

  test('lanza un error claro con configuración inválida', () => {
    process.env.RAFFLE_TOTAL_NUMBERS = '1';
    expect(() => getConfig()).toThrow(/Configuración inválida/);
  });

  test('una variable vacía usa el valor por defecto', () => {
    process.env.RAFFLE_NAME = '';
    process.env.RAFFLE_TOTAL_NUMBERS = '';
    const config = getConfig();
    expect(config.raffleName).toBe('Rifa Solidaria');
    expect(config.totalNumbers).toBe(100);
  });

  test('rechaza un RAFFLE_START_NUMBER negativo', () => {
    process.env.RAFFLE_START_NUMBER = '-5';
    expect(() => getConfig()).toThrow(/Configuración inválida/);
  });

  test('rechaza una ADMIN_KEY demasiado corta', () => {
    process.env.ADMIN_KEY = 'corta';
    expect(() => getConfig()).toThrow(/Configuración inválida/);
  });

  test('cachea la configuración hasta resetConfigCache', () => {
    const first = getConfig();
    process.env.RAFFLE_NAME = 'Otro nombre';
    expect(getConfig()).toBe(first);
    resetConfigCache();
    expect(getConfig().raffleName).toBe('Otro nombre');
  });
});
