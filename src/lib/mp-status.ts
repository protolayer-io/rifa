/** Estado de Mercado Pago tal como lo ve el organizador (va al navegador). */
export type MpStatus = (
  | {
      kind: 'connected';
      /** `manual`: credenciales pegadas por el organizador (no vencen). */
      source: 'oauth' | 'manual';
      nickname: string | null;
      email: string | null;
      expiresAt: string;
      refreshError: string | null;
    }
  | { kind: 'owner_token' }
  | { kind: 'not_connected'; missingVariables: string[] }
) & {
  /** Si el dueño configuró la aplicación OAuth (botón "Conectar con Mercado Pago"). */
  oauthAvailable: boolean;
};

export type MpOutcome = 'conectado' | 'cancelado' | 'error' | null;

export function parseMpOutcome(value: string | string[] | undefined): MpOutcome {
  return value === 'conectado' || value === 'cancelado' || value === 'error' ? value : null;
}
