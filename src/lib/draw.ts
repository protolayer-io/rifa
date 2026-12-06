import { z } from 'zod';
import type { Db } from './db';
import { DRAW_LIMITS, DrawValidationError, localInputToIso, type RaffleDraw } from './draw-types';
import { getRaffleSettings } from './settings';

export * from './draw-types';

const optionalText = (max: number, label: string) =>
  z
    .string()
    .optional()
    .nullable()
    .transform((value) => value?.trim() || null)
    .refine((value) => value === null || value.length <= max, `${label}: máximo ${max} caracteres`);

const drawInputSchema = z.object({
  prize: optionalText(DRAW_LIMITS.prize, 'Premio'),
  /** Valor de `datetime-local` en hora argentina, o vacío. */
  drawAt: z.string().optional().nullable(),
  drawMethod: optionalText(DRAW_LIMITS.method, 'Cómo se sortea'),
  autoPause: z.boolean().optional(),
});

export type DrawInput = z.input<typeof drawInputSchema>;

interface DrawRow {
  prize: string | null;
  draw_at: string | null;
  draw_method: string | null;
  auto_pause: number;
  winning_number: number | null;
}

export function getDraw(db: Db): RaffleDraw {
  const row = db.prepare('SELECT * FROM raffle_draw WHERE id = 1').get() as DrawRow | undefined;
  return {
    prize: row?.prize ?? null,
    drawAt: row?.draw_at ?? null,
    drawMethod: row?.draw_method ?? null,
    autoPause: row ? row.auto_pause === 1 : true,
    winningNumber: row?.winning_number ?? null,
  };
}

/** Guarda premio, fecha y forma del sorteo (el ganador se carga aparte). */
export function saveDraw(db: Db, input: DrawInput, now: Date = new Date()): RaffleDraw {
  const parsed = drawInputSchema.safeParse(input);
  if (!parsed.success) throw new DrawValidationError(parsed.error.issues[0]?.message ?? 'Datos inválidos');
  const { prize, drawMethod } = parsed.data;
  const drawAt = parsed.data.drawAt?.trim() ? localInputToIso(parsed.data.drawAt.trim()) : null;
  const autoPause = parsed.data.autoPause ?? true;
  db.prepare(
    `INSERT INTO raffle_draw (id, prize, draw_at, draw_method, auto_pause, updated_at)
     VALUES (1, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET prize = excluded.prize, draw_at = excluded.draw_at,
       draw_method = excluded.draw_method, auto_pause = excluded.auto_pause, updated_at = excluded.updated_at`,
  ).run(prize, drawAt, drawMethod, autoPause ? 1 : 0, now.toISOString());
  return getDraw(db);
}

export interface Winner {
  number: number;
  buyerName: string;
  buyerContact: string;
}

/** Carga (o borra, con null) el número ganador. Tiene que estar vendido. */
export function setWinningNumber(db: Db, number: number | null, now: Date = new Date()): Winner | null {
  if (number === null) {
    db.prepare('UPDATE raffle_draw SET winning_number = NULL, updated_at = ? WHERE id = 1').run(now.toISOString());
    return null;
  }
  const settings = getRaffleSettings(db);
  if (!settings) throw new DrawValidationError('Primero hay que configurar la rifa');
  if (!Number.isInteger(number) || number < settings.startNumber || number > settings.lastNumber) {
    throw new DrawValidationError(`El número tiene que estar entre los de la rifa (del ${settings.startNumber} al ${settings.lastNumber})`);
  }
  const buyer = db
    .prepare(
      `SELECT o.buyer_name, o.buyer_contact FROM order_numbers n JOIN orders o ON o.id = n.order_id
       WHERE n.number = ? AND o.status = 'paid'`,
    )
    .get(number) as { buyer_name: string; buyer_contact: string } | undefined;
  if (!buyer) throw new DrawValidationError(`El número ${number} no está vendido`);
  db.prepare(
    `INSERT INTO raffle_draw (id, winning_number, updated_at) VALUES (1, ?, ?)
     ON CONFLICT (id) DO UPDATE SET winning_number = excluded.winning_number, updated_at = excluded.updated_at`,
  ).run(number, now.toISOString());
  return { number, buyerName: buyer.buyer_name, buyerContact: buyer.buyer_contact };
}

/** Quién compró el número ganador (para el panel), o null. */
export function getWinner(db: Db): Winner | null {
  const { winningNumber } = getDraw(db);
  if (winningNumber === null) return null;
  const buyer = db
    .prepare(
      `SELECT o.buyer_name, o.buyer_contact FROM order_numbers n JOIN orders o ON o.id = n.order_id
       WHERE n.number = ? AND o.status = 'paid'`,
    )
    .get(winningNumber) as { buyer_name: string; buyer_contact: string } | undefined;
  return buyer ? { number: winningNumber, buyerName: buyer.buyer_name, buyerContact: buyer.buyer_contact } : null;
}
