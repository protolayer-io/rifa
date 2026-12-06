import { timingSafeEqual } from 'node:crypto';
import { z } from 'zod';
import { hasAdminUser } from './auth';
import { MIN_PASSWORD_LENGTH } from './auth-rules';
import type { Db } from './db';
import { getRaffleSettings } from './settings';

import type { SetupStep } from './setup-steps';

export { SETUP_STEPS, type SetupStep } from './setup-steps';

export interface SetupProgress {
  /** Primer paso sin completar (donde retoma el organizador). */
  step: SetupStep;
  hasAccount: boolean;
  hasSettings: boolean;
  hasMercadoPago: boolean;
  isComplete: boolean;
}

/**
 * El progreso se deduce de lo que ya está guardado (cuenta, configuración,
 * Mercado Pago), así que si el organizador cierra la pestaña, al volver
 * retoma donde estaba.
 */
export function getSetupProgress(db: Db, options: { hasMercadoPago: boolean }): SetupProgress {
  const hasAccount = hasAdminUser(db);
  const settings = getRaffleSettings(db);
  const hasSettings = settings !== null;
  const { hasMercadoPago } = options;
  const step: SetupStep = !hasAccount ? 1 : !hasSettings ? 2 : !hasMercadoPago ? 3 : 4;
  return {
    step,
    hasAccount,
    hasSettings,
    hasMercadoPago,
    isComplete: Boolean(settings?.setupCompletedAt),
  };
}

/** Compara en tiempo constante el código que el dueño le pasó al organizador. */
export function isValidSetupCode(provided: string, expected: string | undefined): boolean {
  if (!expected) return false;
  const a = Buffer.from(provided.trim(), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}

export const accountInputSchema = z
  .object({
    code: z.string().trim().min(1, 'Ingresá el código de acceso').max(200),
    email: z.string().trim().max(200).pipe(z.email('Ingresá un email válido')),
    password: z
      .string()
      .min(MIN_PASSWORD_LENGTH, `La contraseña tiene que tener al menos ${MIN_PASSWORD_LENGTH} caracteres`)
      .max(200, 'La contraseña es demasiado larga'),
    passwordConfirm: z.string(),
  })
  .refine((data) => data.password === data.passwordConfirm, {
    message: 'Las contraseñas no coinciden',
    path: ['passwordConfirm'],
  });
