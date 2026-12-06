'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatArs } from '@/lib/money';
import type { MpStatus } from '@/lib/mp-status';
import { maxRevenueCents } from '@/lib/raffle-range';
import type { RaffleSettings } from '@/lib/settings';
import type { SetupCheck } from '@/lib/setup-checks';
import { ErrorMessage, PRIMARY_BUTTON, SECONDARY_BUTTON } from './fields';

interface ReviewStepProps {
  settings: RaffleSettings | null;
  mpStatus: MpStatus;
  onBack: () => void;
}

function mpAccountLabel(status: MpStatus): string {
  if (status.kind === 'connected') return status.nickname ?? status.email ?? 'Conectada';
  if (status.kind === 'owner_token') return 'Configurada por el dueño del sitio';
  return 'Sin conectar';
}

function checkIcon(check: SetupCheck): string {
  if (check.ok) return '✅';
  return check.blocking ? '❌' : '⚠️';
}

/** Paso 4: resumen, chequeos automáticos y "Publicar rifa". */
export function ReviewStep({ settings, mpStatus, onBack }: ReviewStepProps) {
  const [checks, setChecks] = useState<SetupCheck[] | null>(null);
  const [canPublish, setCanPublish] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPublishing, setIsPublishing] = useState(false);

  const runChecks = useCallback(async () => {
    setChecks(null);
    setError(null);
    try {
      const res = await fetch('/api/setup/checks');
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? 'No se pudieron hacer los chequeos');
        return;
      }
      setChecks(json.data.checks);
      setCanPublish(json.data.canPublish);
    } catch {
      setError('Error de conexión. Revisá tu internet e intentá de nuevo.');
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(runChecks, 0);
    return () => clearTimeout(timer);
  }, [runChecks]);

  const publish = async () => {
    setIsPublishing(true);
    setError(null);
    try {
      const res = await fetch('/api/setup/publish', { method: 'POST' });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? 'No se pudo publicar');
        return;
      }
      window.location.assign('/admin?bienvenida=1');
    } catch {
      setError('Error de conexión. Revisá tu internet e intentá de nuevo.');
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-bold text-slate-800">Revisá y publicá</h2>
        <p className="mt-1 text-slate-600">Último paso: fijate que esté todo bien.</p>
      </div>

      {settings && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 rounded-2xl bg-violet-50 p-4 text-sm">
          <dt className="text-slate-500">Rifa</dt>
          <dd className="font-semibold text-slate-800">{settings.raffleName}</dd>
          {settings.raffleDescription && (
            <>
              <dt className="text-slate-500">Para</dt>
              <dd className="text-slate-800">{settings.raffleDescription}</dd>
            </>
          )}
          <dt className="text-slate-500">Números</dt>
          <dd className="text-slate-800">
            Del {settings.startNumber} al {settings.lastNumber}
          </dd>
          <dt className="text-slate-500">Precio</dt>
          <dd className="text-slate-800">{formatArs(settings.unitPriceCents)} cada uno</dd>
          <dt className="text-slate-500">Si vendés todo</dt>
          <dd className="text-slate-800">
            {formatArs(maxRevenueCents(settings.unitPriceCents, settings.totalNumbers))}
          </dd>
          <dt className="text-slate-500">Mercado Pago</dt>
          <dd className="text-slate-800">{mpAccountLabel(mpStatus)}</dd>
        </dl>
      )}

      <section aria-label="Chequeos">
        <h3 className="text-sm font-semibold text-slate-700">Chequeos automáticos</h3>
        {checks === null && !error && (
          <p className="mt-2 text-sm text-slate-500">Revisando que todo funcione…</p>
        )}
        {checks && (
          <ul className="mt-2 space-y-2">
            {checks.map((check) => (
              <li key={check.id} className="flex gap-3 rounded-xl border border-slate-100 p-3 text-sm">
                <span aria-hidden="true">{checkIcon(check)}</span>
                <span>
                  <span className="block font-medium text-slate-800">{check.title}</span>
                  <span className="text-slate-500">{check.detail}</span>
                </span>
              </li>
            ))}
          </ul>
        )}
        {checks && (
          <button type="button" onClick={runChecks} className="mt-2 text-sm font-medium text-violet-600">
            Volver a revisar
          </button>
        )}
      </section>

      {error && <ErrorMessage>{error}</ErrorMessage>}

      <div className="flex justify-between gap-3">
        <button type="button" onClick={onBack} className={SECONDARY_BUTTON}>
          Atrás
        </button>
        <button
          type="button"
          onClick={publish}
          disabled={!canPublish || isPublishing}
          className={PRIMARY_BUTTON}
        >
          {isPublishing ? 'Publicando…' : 'Publicar rifa 🎉'}
        </button>
      </div>
    </div>
  );
}
