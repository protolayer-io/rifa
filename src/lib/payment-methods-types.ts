/** Otras formas de ayudar (sin dependencias de Node: sirve en el cliente). */

export const REGIONS = {
  AR: { label: 'Argentina', flag: '🇦🇷' },
  VE: { label: 'Venezuela', flag: '🇻🇪' },
  US: { label: 'Estados Unidos', flag: '🇺🇸' },
  ES: { label: 'España', flag: '🇪🇸' },
  CL: { label: 'Chile', flag: '🇨🇱' },
  CO: { label: 'Colombia', flag: '🇨🇴' },
  PE: { label: 'Perú', flag: '🇵🇪' },
  UY: { label: 'Uruguay', flag: '🇺🇾' },
  MX: { label: 'México', flag: '🇲🇽' },
  INT: { label: 'Internacional', flag: '🌎' },
} as const;

export type RegionCode = keyof typeof REGIONS;

interface FieldDef {
  key: string;
  label: string;
  placeholder?: string;
}

export const KINDS = {
  bank_ar: {
    label: 'Transferencia (alias o CBU/CVU)',
    fields: [
      { key: 'alias', label: 'Alias', placeholder: 'comedor.ayuda' },
      { key: 'cbu', label: 'CBU/CVU', placeholder: '22 números' },
      { key: 'bank', label: 'Banco o billetera', placeholder: 'Banco Nación' },
    ],
  },
  bank: {
    label: 'Transferencia bancaria',
    fields: [
      { key: 'bank', label: 'Banco' },
      { key: 'account', label: 'Número de cuenta o IBAN' },
    ],
  },
  pago_movil: {
    label: 'Pago Móvil',
    fields: [
      { key: 'bank', label: 'Banco', placeholder: 'Banesco' },
      { key: 'phone', label: 'Teléfono', placeholder: '0414-1234567' },
      { key: 'document', label: 'Cédula o RIF (si el medio lo pide)' },
    ],
  },
  zelle: { label: 'Zelle', fields: [{ key: 'account', label: 'Email o teléfono' }] },
  paypal: { label: 'PayPal', fields: [{ key: 'account', label: 'Email o link de PayPal', placeholder: 'paypal.me/...' }] },
  other: {
    label: 'Otro',
    fields: [
      { key: 'name', label: 'Nombre del medio', placeholder: 'Binance Pay' },
      { key: 'account', label: 'Cuenta, usuario o link' },
    ],
  },
} as const satisfies Record<string, { label: string; fields: readonly FieldDef[] }>;

export type PaymentKind = keyof typeof KINDS;

export interface PaymentMethod {
  id: string;
  position: number;
  region: RegionCode;
  kind: PaymentKind;
  holder: string | null;
  instructions: string | null;
  fields: Record<string, string>;
}

/** Filas "etiqueta: valor" para mostrar (en el orden del tipo, más el titular). */
export function methodFields(method: PaymentMethod): { label: string; value: string }[] {
  const rows: { label: string; value: string }[] = KINDS[method.kind].fields
    .filter((field) => method.fields[field.key])
    .map((field) => ({ label: field.label, value: method.fields[field.key] }));
  if (method.holder) rows.push({ label: 'Titular', value: method.holder });
  return rows;
}

/** Título de la tarjeta: el nombre del medio "Otro" o el del tipo. */
export function methodTitle(method: PaymentMethod): string {
  return method.kind === 'other' ? method.fields.name ?? KINDS.other.label : KINDS[method.kind].label;
}
