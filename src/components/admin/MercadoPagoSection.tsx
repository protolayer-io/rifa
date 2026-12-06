'use client';

import { useState } from 'react';
import type { MpOutcome, MpStatus } from '@/lib/mp-status';
import { ManualCredentialsForm } from '../ManualCredentialsForm';
import { Card, Notice } from './Card';

function CredentialsDetails({ label }: { label: string }) {
  return (
    <details className="rounded-2xl border border-slate-200 p-4">
      <summary className="cursor-pointer font-medium text-slate-700">{label}</summary>
      <div className="mt-3">
        <ManualCredentialsForm />
      </div>
    </details>
  );
}

interface MercadoPagoSectionProps {
  status: MpStatus;
  outcome: MpOutcome;
}

const START_URL = '/api/mercadopago/oauth/start';

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('es-AR', { dateStyle: 'long' }).format(new Date(iso));
}

/** Cuenta conectada, vencimiento del permiso, reconectar y desconectar. */
export function MercadoPagoSection({ status, outcome }: MercadoPagoSectionProps) {
  const [error, setError] = useState<string | null>(null);

  const disconnect = async () => {
    if (!confirm('¿Desconectar Mercado Pago? Las ventas se van a pausar hasta que conectes una cuenta.')) {
      return;
    }
    setError(null);
    try {
      const res = await fetch('/api/mercadopago/disconnect', { method: 'POST' });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? 'No se pudo desconectar');
        return;
      }
      window.location.reload();
    } catch {
      setError('Error de conexión. Revisá tu internet e intentá de nuevo.');
    }
  };

  return (
    <Card title="Mercado Pago">
      <div className="space-y-3 text-sm text-slate-700">
        {outcome === 'conectado' && <Notice tone="ok">✅ Mercado Pago quedó conectado.</Notice>}
        {outcome === 'cancelado' && (
          <Notice tone="warn">No se completó la conexión: no se autorizó el acceso en Mercado Pago.</Notice>
        )}
        {outcome === 'error' && (
          <Notice tone="error">No pudimos conectar la cuenta. Probá de nuevo.</Notice>
        )}

        {status.kind === 'connected' && (
          <>
            <p>
              Cuenta conectada: <strong>{status.nickname ?? status.email ?? 'sin nombre'}</strong>
              {status.nickname && status.email && ` (${status.email})`}
            </p>
            {status.source === 'manual' ? (
              <p className="text-slate-500">Conectada con tus credenciales (Access Token).</p>
            ) : (
              <p className="text-slate-500">
                El permiso vence el {formatDate(status.expiresAt)} y se renueva solo.
              </p>
            )}
            {status.refreshError && (
              <Notice tone="error">
                ⚠️ No pudimos renovar el permiso de Mercado Pago. Volvé a conectar Mercado Pago para
                seguir cobrando.
              </Notice>
            )}
            <div className="flex flex-wrap gap-2">
              {status.oauthAvailable && (
                <a
                  href={START_URL}
                  className="rounded-xl bg-sky-500 px-4 py-2 font-semibold text-white hover:bg-sky-600"
                >
                  Reconectar
                </a>
              )}
              <button
                type="button"
                onClick={disconnect}
                className="rounded-xl px-4 py-2 font-semibold text-rose-600 hover:bg-rose-50"
              >
                Desconectar
              </button>
            </div>
            <CredentialsDetails label="Cambiar las credenciales" />
          </>
        )}

        {status.kind === 'owner_token' && (
          <p>Configurado por el dueño del sitio con su propio token.</p>
        )}

        {status.kind === 'not_connected' && (
          <>
            <Notice tone="warn">No hay ninguna cuenta conectada: no se puede cobrar.</Notice>
            {status.oauthAvailable ? (
              <>
                <a
                  href={START_URL}
                  className="inline-block rounded-xl bg-sky-500 px-4 py-2 font-semibold text-white hover:bg-sky-600"
                >
                  Conectar con Mercado Pago
                </a>
                <CredentialsDetails label="¿Preferís usar tus credenciales?" />
              </>
            ) : (
              <ManualCredentialsForm />
            )}
          </>
        )}

        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </Card>
  );
}
