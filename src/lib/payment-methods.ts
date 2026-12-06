import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Db } from './db';
import { KINDS, REGIONS, type PaymentKind, type PaymentMethod, type RegionCode } from './payment-methods-types';

export * from './payment-methods-types';

export const MAX_PAYMENT_METHODS = 10;
const FIELD_MAX = 120;
const INSTRUCTIONS_MAX = 300;

export class PaymentMethodValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'PaymentMethodValidationError';
  }
}

export interface PaymentMethodInput {
  region: string;
  kind: string;
  holder?: string | null;
  instructions?: string | null;
  fields: Record<string, string | undefined>;
}

/** Qué datos exige cada tipo (devuelve el mensaje de error o null). */
const REQUIRED: Record<PaymentKind, (f: Record<string, string>) => string | null> = {
  bank_ar: (f) => {
    if (!f.alias && !f.cbu) return 'Escribí el alias o el CBU/CVU';
    if (f.cbu && !/^\d{22}$/.test(f.cbu.replace(/\s/g, ''))) return 'El CBU/CVU tiene 22 números';
    return null;
  },
  bank: (f) => (f.bank && f.account ? null : 'Escribí el banco y el número de cuenta'),
  pago_movil: (f) => (f.bank && f.phone ? null : 'Escribí el banco y el teléfono'),
  zelle: (f) => (f.account ? null : 'Escribí el email o teléfono de Zelle'),
  paypal: (f) => (f.account ? null : 'Escribí el email o link de PayPal'),
  other: (f) => (f.name && f.account ? null : 'Escribí el nombre del medio y la cuenta'),
};

const optionalText = (max: number, label: string) =>
  z
    .string()
    .optional()
    .nullable()
    .transform((value) => value?.trim() || null)
    .refine((value) => value === null || value.length <= max, `${label}: máximo ${max} caracteres`);

const baseSchema = z.object({
  region: z.string().refine((r) => r in REGIONS, 'Elegí el país o región'),
  kind: z.string().refine((k) => k in KINDS, 'Elegí el medio de pago'),
  holder: optionalText(FIELD_MAX, 'Titular'),
  instructions: optionalText(INSTRUCTIONS_MAX, 'Instrucciones'),
  fields: z.record(z.string(), z.string().optional()),
});

/** Valida y normaliza: solo los campos del tipo, recortados y sin vacíos. */
function parseInput(input: PaymentMethodInput): Omit<PaymentMethod, 'id' | 'position'> {
  const parsed = baseSchema.safeParse(input);
  if (!parsed.success) throw new PaymentMethodValidationError(parsed.error.issues[0]?.message ?? 'Datos inválidos');
  const kind = parsed.data.kind as PaymentKind;
  const fields: Record<string, string> = {};
  for (const { key, label } of KINDS[kind].fields) {
    const value = parsed.data.fields[key]?.trim();
    if (!value) continue;
    if (value.length > FIELD_MAX) throw new PaymentMethodValidationError(`${label}: máximo ${FIELD_MAX} caracteres`);
    fields[key] = value;
  }
  const missing = REQUIRED[kind](fields);
  if (missing) throw new PaymentMethodValidationError(missing);
  return {
    region: parsed.data.region as RegionCode,
    kind,
    holder: parsed.data.holder,
    instructions: parsed.data.instructions,
    fields,
  };
}

interface Row {
  id: string;
  position: number;
  region: RegionCode;
  kind: PaymentKind;
  holder: string | null;
  instructions: string | null;
  fields_json: string;
}

const toMethod = (row: Row): PaymentMethod => ({
  id: row.id,
  position: row.position,
  region: row.region,
  kind: row.kind,
  holder: row.holder,
  instructions: row.instructions,
  fields: JSON.parse(row.fields_json) as Record<string, string>,
});

export function listPaymentMethods(db: Db): PaymentMethod[] {
  return (db.prepare('SELECT * FROM payment_methods ORDER BY position').all() as Row[]).map(toMethod);
}

function getPaymentMethod(db: Db, id: string): PaymentMethod | null {
  const row = db.prepare('SELECT * FROM payment_methods WHERE id = ?').get(id) as Row | undefined;
  return row ? toMethod(row) : null;
}

export function addPaymentMethod(db: Db, input: PaymentMethodInput, now: Date = new Date()): PaymentMethod {
  const method = parseInput(input);
  const id = randomUUID();
  db.transaction(() => {
    const { count } = db.prepare('SELECT COUNT(*) AS count FROM payment_methods').get() as { count: number };
    if (count >= MAX_PAYMENT_METHODS) {
      throw new PaymentMethodValidationError(`Podés cargar hasta ${MAX_PAYMENT_METHODS} medios.`);
    }
    db.prepare(
      `INSERT INTO payment_methods (id, position, region, kind, holder, instructions, fields_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(id, count, method.region, method.kind, method.holder, method.instructions, JSON.stringify(method.fields), now.toISOString());
  })();
  return getPaymentMethod(db, id)!;
}

export function updatePaymentMethod(db: Db, id: string, input: PaymentMethodInput): PaymentMethod | null {
  const method = parseInput(input);
  const result = db
    .prepare('UPDATE payment_methods SET region = ?, kind = ?, holder = ?, instructions = ?, fields_json = ? WHERE id = ?')
    .run(method.region, method.kind, method.holder, method.instructions, JSON.stringify(method.fields), id);
  return result.changes ? getPaymentMethod(db, id) : null;
}

export function deletePaymentMethod(db: Db, id: string): boolean {
  return db.transaction(() => {
    const result = db.prepare('DELETE FROM payment_methods WHERE id = ?').run(id);
    if (!result.changes) return false;
    const ids = db.prepare('SELECT id FROM payment_methods ORDER BY position').all() as { id: string }[];
    const setPosition = db.prepare('UPDATE payment_methods SET position = ? WHERE id = ?');
    ids.forEach((row, index) => setPosition.run(index, row.id));
    return true;
  })();
}
