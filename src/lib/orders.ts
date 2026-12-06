import { randomUUID } from 'node:crypto';
import type { Db } from './db';
import { lastNumber } from './raffle-range';
import { normalizeContact } from './validation';

export type OrderStatus = 'pending' | 'paid' | 'expired' | 'cancelled' | 'conflict';
/** `transfer`: reservada para pagar por transferencia u otro medio (la confirma el admin). */
export type PaymentKindOfOrder = 'mercadopago' | 'transfer';
/** `donation`: aporte sin números ("Doná lo que quieras"). */
export type OrderKind = 'numbers' | 'donation';

export interface Order {
  id: string;
  buyerName: string;
  buyerContact: string;
  status: OrderStatus;
  kind: OrderKind;
  paymentKind: PaymentKindOfOrder;
  unitPriceCents: number;
  totalAmountCents: number;
  numbers: number[];
  mpPreferenceId: string | null;
  mpPaymentId: string | null;
  /** Órdenes de la API de Orders de Mercado Pago (link y QR) de esta compra. */
  mpOrderIds: string[];
  createdAt: string;
  expiresAt: string | null;
  paidAt: string | null;
}

export interface GridState {
  sold: number[];
  reserved: number[];
}

/** Marcador de pago registrado a mano por el admin (efectivo, transferencia…). */
export const MANUAL_PAYMENT_ID = 'manual';

export class NumbersUnavailableError extends Error {
  constructor(public readonly numbers: number[]) {
    super(`Números no disponibles: ${numbers.join(', ')}`);
    this.name = 'NumbersUnavailableError';
  }
}

export class TooManyReservedError extends Error {
  constructor(public readonly limit: number) {
    super(`Superaste el máximo de ${limit} números reservados sin pagar`);
    this.name = 'TooManyReservedError';
  }
}

interface OrderRow {
  id: string;
  buyer_name: string;
  buyer_contact: string;
  status: OrderStatus;
  payment_kind: PaymentKindOfOrder;
  kind: OrderKind;
  unit_price: number;
  total_amount: number;
  numbers_json: string;
  mp_preference_id: string | null;
  mp_payment_id: string | null;
  mp_order_ids: string;
  created_at: string;
  expires_at: string | null;
  paid_at: string | null;
}

function rowToOrder(row: OrderRow): Order {
  return {
    id: row.id,
    buyerName: row.buyer_name,
    buyerContact: row.buyer_contact,
    status: row.status,
    kind: row.kind,
    paymentKind: row.payment_kind,
    unitPriceCents: row.unit_price,
    totalAmountCents: row.total_amount,
    numbers: JSON.parse(row.numbers_json) as number[],
    mpPreferenceId: row.mp_preference_id,
    mpPaymentId: row.mp_payment_id,
    mpOrderIds: JSON.parse(row.mp_order_ids) as string[],
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    paidAt: row.paid_at,
  };
}

/** Marca como expiradas las órdenes pendientes vencidas y libera sus números. */
export function expireStaleOrders(db: Db, now: Date = new Date()): number {
  const nowIso = now.toISOString();
  const run = db.transaction(() => {
    const stale = db
      .prepare(
        `SELECT id FROM orders WHERE status = 'pending' AND expires_at IS NOT NULL AND expires_at < ?`,
      )
      .all(nowIso) as { id: string }[];
    if (stale.length === 0) return 0;
    const release = db.prepare(`DELETE FROM order_numbers WHERE order_id = ?`);
    const expire = db.prepare(`UPDATE orders SET status = 'expired' WHERE id = ?`);
    for (const { id } of stale) {
      release.run(id);
      expire.run(id);
    }
    return stale.length;
  });
  return run();
}

export function getGridState(db: Db, now: Date = new Date()): GridState {
  expireStaleOrders(db, now);
  const rows = db
    .prepare(
      `SELECT n.number AS number, o.status AS status
       FROM order_numbers n JOIN orders o ON o.id = n.order_id`,
    )
    .all() as { number: number; status: OrderStatus }[];
  const sold: number[] = [];
  const reserved: number[] = [];
  for (const row of rows) {
    if (row.status === 'paid' || row.status === 'conflict') sold.push(row.number);
    else reserved.push(row.number);
  }
  return { sold: sold.sort((a, b) => a - b), reserved: reserved.sort((a, b) => a - b) };
}

export interface CreateOrderInput {
  buyerName: string;
  buyerContact: string;
  numbers: number[];
  unitPriceCents: number;
  startNumber: number;
  totalNumbers: number;
  reservationMinutes: number;
  /** IP del comprador (null si no se pudo determinar). */
  clientIp?: string | null;
  /**
   * Máximo de números reservados sin pagar por comprador (misma IP o mismo
   * contacto), sumando todas sus órdenes pendientes. Sin valor no se limita.
   */
  maxReservedPerClient?: number;
  paymentKind?: PaymentKindOfOrder;
  now?: Date;
}

function countReservedByClient(db: Db, clientIp: string | null, contactKey: string): number {
  const row = db
    .prepare(
      `SELECT COUNT(*) AS c FROM order_numbers n JOIN orders o ON o.id = n.order_id
       WHERE o.status = 'pending' AND (o.contact_key = ? OR (? IS NOT NULL AND o.client_ip = ?))`,
    )
    .get(contactKey, clientIp, clientIp) as { c: number };
  return row.c;
}

export function createOrder(db: Db, input: CreateOrderInput): Order {
  const now = input.now ?? new Date();
  const numbers = [...new Set(input.numbers)].sort((a, b) => a - b);

  if (numbers.length === 0) throw new Error('Debe seleccionar al menos un número');
  const last = lastNumber(input.startNumber, input.totalNumbers);
  const outOfRange = numbers.filter(
    (n) => !Number.isInteger(n) || n < input.startNumber || n > last,
  );
  if (outOfRange.length > 0) {
    throw new Error(`Números fuera de rango: ${outOfRange.join(', ')}`);
  }

  expireStaleOrders(db, now);

  const clientIp = input.clientIp ?? null;
  const contactKey = normalizeContact(input.buyerContact);

  const run = db.transaction((): Order => {
    if (input.maxReservedPerClient !== undefined) {
      const reserved = countReservedByClient(db, clientIp, contactKey);
      if (reserved + numbers.length > input.maxReservedPerClient) {
        throw new TooManyReservedError(input.maxReservedPerClient);
      }
    }

    const placeholders = numbers.map(() => '?').join(',');
    const taken = db
      .prepare(`SELECT number FROM order_numbers WHERE number IN (${placeholders})`)
      .all(...numbers) as { number: number }[];
    if (taken.length > 0) {
      throw new NumbersUnavailableError(taken.map((t) => t.number));
    }

    const id = randomUUID();
    const expiresAt = new Date(now.getTime() + input.reservationMinutes * 60_000).toISOString();
    const total = input.unitPriceCents * numbers.length;

    db.prepare(
      `INSERT INTO orders (id, buyer_name, buyer_contact, status, unit_price, total_amount,
                           numbers_json, created_at, expires_at, client_ip, contact_key, payment_kind)
       VALUES (?, ?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      id,
      input.buyerName,
      input.buyerContact,
      input.unitPriceCents,
      total,
      JSON.stringify(numbers),
      now.toISOString(),
      expiresAt,
      clientIp,
      contactKey,
      input.paymentKind ?? 'mercadopago',
    );

    const insertNumber = db.prepare(`INSERT INTO order_numbers (number, order_id) VALUES (?, ?)`);
    for (const n of numbers) insertNumber.run(n, id);

    return getOrder(db, id)!;
  });

  return run();
}

export function getOrder(db: Db, id: string): Order | null {
  const row = db.prepare(`SELECT * FROM orders WHERE id = ?`).get(id) as OrderRow | undefined;
  return row ? rowToOrder(row) : null;
}

export function attachPreference(db: Db, orderId: string, preferenceId: string): void {
  db.prepare(`UPDATE orders SET mp_preference_id = ? WHERE id = ?`).run(preferenceId, orderId);
}

/** Guarda el id de una orden de Mercado Pago (link o QR) de esta compra. */
export function addMpOrderId(db: Db, orderId: string, mpOrderId: string): void {
  db.transaction(() => {
    const order = getOrder(db, orderId);
    if (!order || order.mpOrderIds.includes(mpOrderId)) return;
    db.prepare('UPDATE orders SET mp_order_ids = ? WHERE id = ?').run(JSON.stringify([...order.mpOrderIds, mpOrderId]), orderId);
  })();
}

/** Borra una orden recién creada cuando falla la creación de la preferencia MP. */
export function deleteOrder(db: Db, orderId: string): void {
  const run = db.transaction(() => {
    db.prepare(`DELETE FROM order_numbers WHERE order_id = ?`).run(orderId);
    db.prepare(`DELETE FROM orders WHERE id = ?`).run(orderId);
  });
  run();
}

/**
 * Marca una orden como pagada (idempotente). Si la reserva ya había expirado,
 * intenta re-reclamar los números; si alguno fue tomado por otra orden, la
 * marca `conflict` para resolución manual en el admin.
 *
 * Una notificación repetida del mismo pago nunca cambia la orden (así una
 * orden cancelada por el admin no "resucita"). Un pago nuevo sobre una orden
 * cancelada queda en `conflict` sin tomar números: hay que devolverlo.
 */
export function markOrderPaid(
  db: Db,
  orderId: string,
  mpPaymentId: string,
  now: Date = new Date(),
): Order | null {
  const run = db.transaction((): Order | null => {
    const order = getOrder(db, orderId);
    if (!order) return null;
    if (order.mpPaymentId === mpPaymentId) return order;
    if (order.status === 'paid' || order.status === 'conflict') return order;

    const setPaid = db.prepare(
      `UPDATE orders SET status = ?, mp_payment_id = ?, paid_at = ?, expires_at = NULL WHERE id = ?`,
    );
    if (order.status === 'cancelled') {
      setPaid.run('conflict', mpPaymentId, now.toISOString(), orderId);
      return getOrder(db, orderId);
    }

    const claim = db.prepare(
      `INSERT OR IGNORE INTO order_numbers (number, order_id) VALUES (?, ?)`,
    );
    for (const n of order.numbers) claim.run(n, orderId);

    const owned = db
      .prepare(`SELECT number FROM order_numbers WHERE order_id = ?`)
      .all(orderId) as { number: number }[];
    const hasAll = owned.length === order.numbers.length;

    setPaid.run(hasAll ? 'paid' : 'conflict', mpPaymentId, now.toISOString(), orderId);

    return getOrder(db, orderId);
  });
  return run();
}

/**
 * Cancela una orden y libera sus números. Las órdenes pagadas vía Mercado
 * Pago no se pueden cancelar; las marcadas a mano por el admin sí.
 */
export function cancelOrder(db: Db, orderId: string): Order | null {
  const run = db.transaction((): Order | null => {
    const order = getOrder(db, orderId);
    if (!order) return null;
    if (order.status === 'paid' && order.mpPaymentId !== MANUAL_PAYMENT_ID) {
      throw new Error('No se puede cancelar una orden pagada por Mercado Pago');
    }
    db.prepare(`DELETE FROM order_numbers WHERE order_id = ?`).run(orderId);
    db.prepare(`UPDATE orders SET status = 'cancelled' WHERE id = ?`).run(orderId);
    return getOrder(db, orderId);
  });
  return run();
}

export function listOrders(db: Db, now: Date = new Date()): Order[] {
  expireStaleOrders(db, now);
  const rows = db
    .prepare(`SELECT * FROM orders ORDER BY created_at DESC`)
    .all() as OrderRow[];
  return rows.map(rowToOrder);
}
