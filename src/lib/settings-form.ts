import { maxRevenueCents } from './raffle-range';
import {
  DEFAULT_MAX_NUMBERS_PER_ORDER,
  DEFAULT_RESERVATION_MINUTES,
  lastNumber,
  raffleSettingsInputSchema,
  type RaffleSettings,
  type ValidRaffleSettings,
} from './settings';
import { arsToCents } from './money';

/** Valores tal como los escribe el organizador (texto). */
export interface SettingsForm {
  raffleName: string;
  raffleDescription: string;
  pricePerNumberArs: string;
  startNumber: string;
  totalNumbers: string;
  reservationMinutes: string;
  maxNumbersPerOrder: string;
}

export type SettingsField = keyof SettingsForm;

export const EMPTY_SETTINGS_FORM: SettingsForm = {
  raffleName: '',
  raffleDescription: '',
  pricePerNumberArs: '',
  startNumber: '1',
  totalNumbers: '100',
  reservationMinutes: String(DEFAULT_RESERVATION_MINUTES),
  maxNumbersPerOrder: String(DEFAULT_MAX_NUMBERS_PER_ORDER),
};

export interface ParsedSettingsForm {
  /** Datos listos para la API, o null si hay errores. */
  input: ValidRaffleSettings | null;
  errors: Partial<Record<SettingsField, string>>;
  /** Rango en vivo (aunque otros campos tengan errores). */
  range: { first: number; last: number; total: number } | null;
  maxRevenueCents: number | null;
}

/** Puntos de miles sin decimales: "1.500", "10.000", "1.000.000". */
const THOUSANDS_ONLY = /^\d{1,3}(\.\d{3})+$/;

/**
 * Precio como lo escribe la gente en Argentina: "1.500" = mil quinientos,
 * "1.500,50" = con centavos. También acepta "1500.50".
 */
function parseArs(text: string): number | undefined {
  const trimmed = text.trim().replace(/^\$\s*/, '');
  if (!trimmed) return undefined;
  if (trimmed.includes(',')) return Number(trimmed.replace(/\./g, '').replace(',', '.'));
  if (THOUSANDS_ONLY.test(trimmed)) return Number(trimmed.replace(/\./g, ''));
  return Number(trimmed);
}

function parseInteger(text: string): number | undefined {
  const trimmed = text.trim();
  return trimmed ? Number(trimmed) : undefined;
}

const fieldSchemas = raffleSettingsInputSchema.shape;

function validNumber<K extends 'startNumber' | 'totalNumbers'>(
  field: K,
  value: number | undefined,
): number | null {
  const parsed = fieldSchemas[field].safeParse(value);
  return parsed.success ? parsed.data : null;
}

export function parseSettingsForm(form: SettingsForm): ParsedSettingsForm {
  const candidate = {
    raffleName: form.raffleName,
    raffleDescription: form.raffleDescription,
    pricePerNumberArs: parseArs(form.pricePerNumberArs),
    startNumber: parseInteger(form.startNumber),
    totalNumbers: parseInteger(form.totalNumbers),
    reservationMinutes: parseInteger(form.reservationMinutes),
    maxNumbersPerOrder: parseInteger(form.maxNumbersPerOrder),
  };
  const parsed = raffleSettingsInputSchema.safeParse(candidate);
  const errors: ParsedSettingsForm['errors'] = {};
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const field = issue.path[0] as SettingsField;
      errors[field] ??= issue.message;
    }
  }

  const start = validNumber('startNumber', candidate.startNumber);
  const total = validNumber('totalNumbers', candidate.totalNumbers);
  const price = errors.pricePerNumberArs ? null : candidate.pricePerNumberArs;
  return {
    input: parsed.success ? parsed.data : null,
    errors,
    range:
      start !== null && total !== null
        ? { first: start, last: lastNumber(start, total), total }
        : null,
    maxRevenueCents:
      total !== null && price !== undefined && price !== null
        ? maxRevenueCents(arsToCents(price), total)
        : null,
  };
}

export function formFromSettings(settings: RaffleSettings | null): SettingsForm {
  if (!settings) return EMPTY_SETTINGS_FORM;
  return {
    raffleName: settings.raffleName,
    raffleDescription: settings.raffleDescription ?? '',
    pricePerNumberArs: String(settings.unitPriceCents / 100).replace('.', ','),
    startNumber: String(settings.startNumber),
    totalNumbers: String(settings.totalNumbers),
    reservationMinutes: String(settings.reservationMinutes),
    maxNumbersPerOrder: String(settings.maxNumbersPerOrder),
  };
}
