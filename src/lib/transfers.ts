import { z } from 'zod';
import type { Db } from './db';
import { formatArs } from './money';
import { expireStaleOrders, getOrder, MANUAL_PAYMENT_ID, markOrderPaid, type Order } from './orders';
import { listPaymentMethods } from './payment-methods';

export class TransferError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'TransferError';
  }
}

export interface TransferSettings {
  /** Ofrecer "Pagar por transferencia u otro medio" en el carrito. */
  enabled: boolean;
  /** Cuánto dura la reserva esperando el comprobante. */
  reservationHours: number;
  /** WhatsApp (solo dígitos, con código de país) para mandar el comprobante. */
  receiptWhatsapp: string | null;
}

const DEFAULTS: TransferSettings = { enabled: false, reservationHours: 24, receiptWhatsapp: null };

const settingsSchema = z.object({
  enabled: z.boolean(),
  reservationHours: z
    .number()
    .int('Las horas tienen que ser un número entero')
    .min(1, 'La reserva tiene que durar entre 1 y 168 horas (una semana)')
    .max(168, 'La reserva tiene que durar entre 1 y 168 horas (una semana)'),
  receiptWhatsapp: z
    .string()
    .optional()
    .nullable()
    .transform((value) => value?.replace(/\D/g, '') || null)
    .refine((value) => value === null || /^\d{8,15}$/.test(value), 'Revisá el WhatsApp: con código de país, por ejemplo +54 9 11 5555-6666'),
});

export type TransferSettingsInput = z.input<typeof settingsSchema>;

interface Row {
  enabled: number;
  reservation_hours: number;
  receipt_whatsapp: string | null;
}

export function getTransferSettings(db: Db): TransferSettings {
  const row = db.prepare('SELECT * FROM transfer_settings WHERE id = 1').get() as Row | undefined;
  if (!row) return DEFAULTS;
  return { enabled: row.enabled === 1, reservationHours: row.reservation_hours, receiptWhatsapp: row.receipt_whatsapp };
}

export function saveTransferSettings(db: Db, input: TransferSettingsInput, now: Date = new Date()): TransferSettings {
  const parsed = settingsSchema.safeParse(input);
  if (!parsed.success) throw new TransferError(parsed.error.issues[0]?.message ?? 'Datos inválidos');
  const { enabled, reservationHours, receiptWhatsapp } = parsed.data;
  db.prepare(
    `INSERT INTO transfer_settings (id, enabled, reservation_hours, receipt_whatsapp, updated_at)
     VALUES (1, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET enabled = excluded.enabled, reservation_hours = excluded.reservation_hours,
       receipt_whatsapp = excluded.receipt_whatsapp, updated_at = excluded.updated_at`,
  ).run(enabled ? 1 : 0, reservationHours, receiptWhatsapp, now.toISOString());
  return getTransferSettings(db);
}

/** Activadas por el organizador y con al menos un medio para mostrar. */
export function isTransferEnabled(db: Db): boolean {
  return getTransferSettings(db).enabled && listPaymentMethods(db).length > 0;
}

/** Código corto para identificar la orden en el comprobante. */
export function orderCode(orderId: string): string {
  return orderId.slice(0, 8).toUpperCase();
}

/** Confirma el pago de una reserva por transferencia (la deja como venta manual). */
export function confirmTransferOrder(db: Db, orderId: string, now: Date = new Date()): Order | null {
  expireStaleOrders(db, now);
  const order = getOrder(db, orderId);
  if (!order) return null;
  if (order.paymentKind !== 'transfer') throw new TransferError('Esta orden no es una reserva por transferencia');
  if (order.status === 'expired') {
    throw new TransferError('La reserva venció y sus números se liberaron. Si te pagó, cargala como venta manual.');
  }
  if (order.status === 'paid') throw new TransferError('La orden ya está pagada');
  if (order.status !== 'pending') throw new TransferError('La orden fue cancelada');
  return markOrderPaid(db, orderId, MANUAL_PAYMENT_ID, now);
}

/** Link de WhatsApp al organizador con los datos de la orden. */
export function receiptWhatsappUrl(
  phone: string,
  order: Pick<Order, 'id' | 'numbers' | 'totalAmountCents'>,
  raffleName: string,
): string {
  const text = [
    `Hola, te mando el comprobante de ${raffleName}.`,
    `Orden ${orderCode(order.id)} — ${order.numbers.length === 1 ? 'número' : 'números'} ${order.numbers.join(', ')} — ${formatArs(order.totalAmountCents)}.`,
  ].join('\n');
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}
