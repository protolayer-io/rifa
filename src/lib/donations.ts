import { randomUUID } from 'node:crypto';
import type { Db } from './db';
import { getOrder, type Order } from './orders';
import { isValidContact, normalizeContact } from './validation';

export const MIN_DONATION_ARS = 100;
export const MAX_DONATION_ARS = 5_000_000;
/** Montos sugeridos en la página (el resto, con "Otro"). */
export const SUGGESTED_DONATIONS_ARS = [2000, 5000, 10000] as const;
export const ANONYMOUS_NAME = 'Anónimo';

export class DonationValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DonationValidationError';
  }
}

export interface DonationSettings {
  enabled: boolean;
}

export function getDonationSettings(db: Db): DonationSettings {
  const row = db.prepare('SELECT enabled FROM donation_settings WHERE id = 1').get() as { enabled: number } | undefined;
  return { enabled: row ? row.enabled === 1 : true };
}

export function saveDonationSettings(db: Db, settings: DonationSettings, now: Date = new Date()): DonationSettings {
  db.prepare(
    `INSERT INTO donation_settings (id, enabled, updated_at) VALUES (1, ?, ?)
     ON CONFLICT (id) DO UPDATE SET enabled = excluded.enabled, updated_at = excluded.updated_at`,
  ).run(settings.enabled ? 1 : 0, now.toISOString());
  return getDonationSettings(db);
}

export interface DonationInput {
  name?: string | null;
  contact?: string | null;
  anonymous?: boolean;
  amountArs: number;
  reservationMinutes: number;
  clientIp?: string | null;
  now?: Date;
}

function validate(input: DonationInput): { name: string; contact: string; amountCents: number } {
  const { amountArs } = input;
  if (!Number.isInteger(amountArs)) throw new DonationValidationError('El monto tiene que ser un número entero de pesos');
  if (amountArs < MIN_DONATION_ARS) throw new DonationValidationError(`El monto mínimo es $${MIN_DONATION_ARS}`);
  if (amountArs > MAX_DONATION_ARS) throw new DonationValidationError(`El monto máximo es $${MAX_DONATION_ARS.toLocaleString('es-AR')}`);
  const name = input.name?.trim() ?? '';
  if (!input.anonymous && (name.length < 2 || name.length > 80)) {
    throw new DonationValidationError('Escribí tu nombre o marcá "Donación anónima"');
  }
  const contact = input.contact?.trim() ?? '';
  if (contact && !isValidContact(contact)) throw new DonationValidationError('Ingresá un email o teléfono válido');
  return { name: input.anonymous ? ANONYMOUS_NAME : name, contact, amountCents: amountArs * 100 };
}

/** Crea una orden de donación (sin números), pendiente de pago como cualquier compra. */
export function createDonation(db: Db, input: DonationInput): Order {
  const { name, contact, amountCents } = validate(input);
  const now = input.now ?? new Date();
  const id = randomUUID();
  const expiresAt = new Date(now.getTime() + input.reservationMinutes * 60_000).toISOString();
  db.prepare(
    `INSERT INTO orders (id, buyer_name, buyer_contact, status, unit_price, total_amount, numbers_json,
                         created_at, expires_at, client_ip, contact_key, payment_kind, kind)
     VALUES (?, ?, ?, 'pending', ?, ?, '[]', ?, ?, ?, ?, 'mercadopago', 'donation')`,
  ).run(id, name, contact, amountCents, amountCents, now.toISOString(), expiresAt, input.clientIp ?? null, contact ? normalizeContact(contact) : null);
  return getOrder(db, id)!;
}
