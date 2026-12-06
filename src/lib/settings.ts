import { z } from 'zod';
import type { Db } from './db';
import { arsToCents } from './money';
import { lastNumber } from './raffle-range';

export { lastNumber } from './raffle-range';

/** Configuración de la rifa que carga el organizador (asistente y panel). */
export interface RaffleSettings {
  raffleName: string;
  raffleDescription: string | null;
  unitPriceCents: number;
  startNumber: number;
  totalNumbers: number;
  lastNumber: number;
  reservationMinutes: number;
  maxNumbersPerOrder: number;
  setupCompletedAt: string | null;
  publishedAt: string | null;
  updatedAt: string;
}

export const DEFAULT_RESERVATION_MINUTES = 15;
export const DEFAULT_MAX_NUMBERS_PER_ORDER = 20;

const hasAtMostTwoDecimals = (n: number) => Math.abs(Math.round(n * 100) - n * 100) < 1e-6;

/** Misma validación en el asistente, el panel y la API. */
export const raffleSettingsInputSchema = z.object({
  raffleName: z
    .string()
    .trim()
    .min(2, 'El nombre de la rifa tiene que tener al menos 2 letras')
    .max(80, 'El nombre de la rifa puede tener hasta 80 caracteres'),
  raffleDescription: z
    .string()
    .trim()
    .max(500, 'La descripción puede tener hasta 500 caracteres')
    .nullish()
    .transform((v) => (v ? v : null)),
  pricePerNumberArs: z.coerce
    .number({ message: 'Ingresá el valor de cada número' })
    .positive('El valor de cada número tiene que ser mayor a 0')
    .max(100_000_000, 'El valor de cada número es demasiado alto')
    .refine(hasAtMostTwoDecimals, 'El valor puede tener como máximo 2 decimales (centavos)'),
  startNumber: z.coerce
    .number({ message: 'Ingresá el número inicial' })
    .int('El número inicial tiene que ser un número entero')
    .min(0, 'El número inicial no puede ser negativo')
    .max(1_000_000, 'El número inicial es demasiado alto'),
  totalNumbers: z.coerce
    .number({ message: 'Ingresá la cantidad de números' })
    .int('La cantidad de números tiene que ser un número entero')
    .min(2, 'La cantidad de números tiene que ser al menos 2')
    .max(10_000, 'La cantidad de números puede ser como máximo 10.000'),
  reservationMinutes: z.coerce
    .number()
    .int('Los minutos de reserva tienen que ser un número entero')
    .min(1, 'La reserva tiene que durar al menos 1 minuto')
    .max(1440, 'La reserva puede durar como máximo 1440 minutos (un día)')
    .default(DEFAULT_RESERVATION_MINUTES),
  maxNumbersPerOrder: z.coerce
    .number()
    .int('El máximo por compra tiene que ser un número entero')
    .min(1, 'El máximo por compra tiene que ser al menos 1')
    .max(1000, 'El máximo por compra puede ser como máximo 1000')
    .default(DEFAULT_MAX_NUMBERS_PER_ORDER),
});

export type RaffleSettingsInput = z.input<typeof raffleSettingsInputSchema>;
export type ValidRaffleSettings = z.output<typeof raffleSettingsInputSchema>;

export function parseRaffleSettingsInput(input: unknown) {
  return raffleSettingsInputSchema.safeParse(input);
}

export class SettingsValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SettingsValidationError';
  }
}

/** El nuevo rango deja afuera números ya vendidos o reservados. */
export class RangeConflictError extends Error {
  constructor(public readonly numbers: number[]) {
    const shown = numbers.slice(0, 10).join(', ') + (numbers.length > 10 ? '…' : '');
    super(
      `No se puede cambiar el rango: estos números ya están vendidos o reservados y quedarían afuera: ${shown}`,
    );
    this.name = 'RangeConflictError';
  }
}

interface SettingsRow {
  raffle_name: string;
  raffle_description: string | null;
  price_per_number_cents: number;
  start_number: number;
  total_numbers: number;
  reservation_minutes: number;
  max_numbers_per_order: number;
  setup_completed_at: string | null;
  published_at: string | null;
  updated_at: string;
}

function rowToSettings(row: SettingsRow): RaffleSettings {
  return {
    raffleName: row.raffle_name,
    raffleDescription: row.raffle_description,
    unitPriceCents: row.price_per_number_cents,
    startNumber: row.start_number,
    totalNumbers: row.total_numbers,
    lastNumber: lastNumber(row.start_number, row.total_numbers),
    reservationMinutes: row.reservation_minutes,
    maxNumbersPerOrder: row.max_numbers_per_order,
    setupCompletedAt: row.setup_completed_at,
    publishedAt: row.published_at,
    updatedAt: row.updated_at,
  };
}

export function getRaffleSettings(db: Db): RaffleSettings | null {
  const row = db.prepare(`SELECT * FROM settings WHERE id = 1`).get() as SettingsRow | undefined;
  return row ? rowToSettings(row) : null;
}

const CACHE_MS = 10_000;

declare global {
  // En globalThis: Next empaqueta este módulo por separado para las páginas y
  // para las rutas de la API; una caché por módulo no se enteraría de que la
  // API guardó un cambio.
  var __rifaSettingsCache: { db: Db; value: RaffleSettings | null; at: number } | undefined;
}

/** Se llama al guardar: la página refleja el cambio en el próximo pedido. */
export function invalidateSettingsCache(): void {
  globalThis.__rifaSettingsCache = undefined;
}

/** Como `getRaffleSettings`, con caché corta para no leer la base en cada pedido. */
export function getCachedRaffleSettings(db: Db, nowMs: number = Date.now()): RaffleSettings | null {
  const cache = globalThis.__rifaSettingsCache;
  if (cache && cache.db === db && nowMs - cache.at < CACHE_MS) return cache.value;
  const value = getRaffleSettings(db);
  globalThis.__rifaSettingsCache = { db, value, at: nowMs };
  return value;
}

function numbersOutsideRange(db: Db, start: number, end: number): number[] {
  return (
    db
      .prepare(`SELECT number FROM order_numbers WHERE number < ? OR number > ? ORDER BY number`)
      .all(start, end) as { number: number }[]
  ).map((r) => r.number);
}

/**
 * Crea o actualiza la configuración. Valida los datos y que el nuevo rango no
 * deje afuera números vendidos o reservados. No cambia el estado de publicación.
 */
export function saveRaffleSettings(
  db: Db,
  input: unknown,
  now: Date = new Date(),
): RaffleSettings {
  const parsed = parseRaffleSettingsInput(input);
  if (!parsed.success) {
    throw new SettingsValidationError(parsed.error.issues[0]?.message ?? 'Datos inválidos');
  }
  const s = parsed.data;
  const run = db.transaction(() => {
    const outside = numbersOutsideRange(db, s.startNumber, lastNumber(s.startNumber, s.totalNumbers));
    if (outside.length > 0) throw new RangeConflictError(outside);
    db.prepare(
      `INSERT INTO settings (id, raffle_name, raffle_description, price_per_number_cents,
         start_number, total_numbers, reservation_minutes, max_numbers_per_order, updated_at)
       VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET
         raffle_name = excluded.raffle_name,
         raffle_description = excluded.raffle_description,
         price_per_number_cents = excluded.price_per_number_cents,
         start_number = excluded.start_number,
         total_numbers = excluded.total_numbers,
         reservation_minutes = excluded.reservation_minutes,
         max_numbers_per_order = excluded.max_numbers_per_order,
         updated_at = excluded.updated_at`,
    ).run(
      s.raffleName,
      s.raffleDescription,
      arsToCents(s.pricePerNumberArs),
      s.startNumber,
      s.totalNumbers,
      s.reservationMinutes,
      s.maxNumbersPerOrder,
      now.toISOString(),
    );
    return getRaffleSettings(db)!;
  });
  const saved = run();
  invalidateSettingsCache();
  return saved;
}

/** Abre (publicada) o pausa las ventas. */
export function setPublished(db: Db, published: boolean, now: Date = new Date()): void {
  db.prepare(`UPDATE settings SET published_at = ?, updated_at = ? WHERE id = 1`).run(
    published ? now.toISOString() : null,
    now.toISOString(),
  );
  invalidateSettingsCache();
}

/** El organizador terminó el asistente de configuración. */
export function markSetupCompleted(db: Db, now: Date = new Date()): void {
  db.prepare(
    `UPDATE settings SET setup_completed_at = COALESCE(setup_completed_at, ?), updated_at = ?
     WHERE id = 1`,
  ).run(now.toISOString(), now.toISOString());
  invalidateSettingsCache();
}

/** Variables con las que se configuraba la rifa antes del asistente. */
const LEGACY_ENV_KEYS = [
  'RAFFLE_NAME',
  'RAFFLE_TOTAL_NUMBERS',
  'RAFFLE_START_NUMBER',
  'RAFFLE_PRICE_PER_NUMBER',
  'MP_ACCESS_TOKEN',
];

/**
 * Compatibilidad: un deploy anterior al asistente se configuraba con
 * variables de entorno y ya está vendiendo. Si no hay configuración en la
 * base pero sí esas variables, se copian y la rifa queda publicada.
 */
export function seedLegacySettings(
  db: Db,
  legacy: Omit<RaffleSettingsInput, 'raffleDescription'>,
  env: Record<string, string | undefined>,
  now: Date = new Date(),
): boolean {
  if (getRaffleSettings(db)) return false;
  if (!LEGACY_ENV_KEYS.some((key) => Boolean(env[key]))) return false;
  saveRaffleSettings(db, legacy, now);
  markSetupCompleted(db, now);
  setPublished(db, true, now);
  return true;
}
