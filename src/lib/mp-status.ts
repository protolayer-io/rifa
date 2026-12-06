/** Estado de Mercado Pago tal como lo ve el organizador (va al navegador). */
export type MpStatus =
  | { kind: 'connected'; nickname: string | null; email: string | null; expiresAt: string; refreshError: string | null }
  | { kind: 'owner_token' }
  | { kind: 'not_connected'; missingVariables: string[] };

export type MpOutcome = 'conectado' | 'cancelado' | 'error' | null;

export function parseMpOutcome(value: string | string[] | undefined): MpOutcome {
  return value === 'conectado' || value === 'cancelado' || value === 'error' ? value : null;
}
