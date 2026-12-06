import { z } from 'zod';
import type { Db } from './db';
import type { FundraisingGoal } from './goal-types';

export * from './goal-types';

const MAX_GOAL_ARS = 1_000_000_000;

export class GoalValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'GoalValidationError';
  }
}

const inputSchema = z.object({
  goalArs: z
    .number()
    .int('La meta tiene que ser un número entero de pesos')
    .min(1, 'La meta tiene que ser mayor a cero')
    .max(MAX_GOAL_ARS, 'Revisá la meta: es demasiado grande')
    .nullable(),
  showAmount: z.boolean(),
});

export type GoalInput = z.input<typeof inputSchema>;

export function getGoal(db: Db): FundraisingGoal {
  const row = db.prepare('SELECT goal_cents, show_amount FROM fundraising_goal WHERE id = 1').get() as
    | { goal_cents: number | null; show_amount: number }
    | undefined;
  return { goalCents: row?.goal_cents ?? null, showAmount: row ? row.show_amount === 1 : true };
}

export function saveGoal(db: Db, input: GoalInput, now: Date = new Date()): FundraisingGoal {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) throw new GoalValidationError(parsed.error.issues[0]?.message ?? 'Datos inválidos');
  const { goalArs, showAmount } = parsed.data;
  db.prepare(
    `INSERT INTO fundraising_goal (id, goal_cents, show_amount, updated_at) VALUES (1, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET goal_cents = excluded.goal_cents, show_amount = excluded.show_amount,
       updated_at = excluded.updated_at`,
  ).run(goalArs === null ? null : goalArs * 100, showAmount ? 1 : 0, now.toISOString());
  return getGoal(db);
}

/**
 * Lo recaudado: órdenes pagadas (Mercado Pago, ventas manuales, transferencias
 * confirmadas y donaciones). No cuenta pendientes, vencidas, canceladas ni en
 * conflicto (esas se resuelven o se devuelven).
 */
export function getRaisedCents(db: Db): number {
  const row = db.prepare(`SELECT COALESCE(SUM(total_amount), 0) AS total FROM orders WHERE status = 'paid'`).get() as {
    total: number;
  };
  return row.total;
}
