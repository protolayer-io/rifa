'use client';

import type { MpOutcome, MpStatus } from '@/lib/mp-status';
import { ErrorMessage, PRIMARY_BUTTON, SECONDARY_BUTTON } from './fields';

interface MercadoPagoStepProps {
  status: MpStatus;
  outcome: MpOutcome;
  onBack: () => void;
  onNext: () => void;
}

const START_URL = '/api/mercadopago/oauth/start';

const OUTCOME_MESSAGES: Record<'cancelado' | 'error', string> = {
  cancelado:
    'No se completó la conexión: en Mercado Pago no se autorizó el acceso. Podés intentarlo de nuevo.',
  error:
    'No pudimos conectar tu cuenta. Volvé a tocar "Conectar con Mercado Pago"; si sigue fallando, avisale al dueño del sitio.',
};

/** Paso 3: conectar la cuenta de Mercado Pago del organizador (OAuth). */
export function MercadoPagoStep({ status, outcome, onBack, onNext }: MercadoPagoStepProps) {
  const isReady = status.kind !== 'not_connected';

  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-slate-800">Conectá Mercado Pago</h2>
        <p className="mt-1 text-slate-600">
          Lo que paguen por los números entra <strong>directo a tu cuenta</strong> de Mercado
          Pago. Nadie más ve tu contraseña ni puede sacar plata de tu cuenta.
        </p>
      </div>

      {status.kind === 'connected' && (
        <div className="rounded-2xl bg-emerald-50 p-4 text-emerald-900">
          <p className="font-semibold">✅ Mercado Pago conectado</p>
          {(status.nickname || status.email) && (
            <p className="mt-1 text-sm">
              Cuenta: <strong>{status.nickname ?? status.email}</strong>
              {status.nickname && status.email && ` (${status.email})`}
            </p>
          )}
          <a href={START_URL} className="mt-2 inline-block text-sm font-medium underline">
            Conectar otra cuenta
          </a>
        </div>
      )}

      {status.kind === 'owner_token' && (
        <div className="rounded-2xl bg-emerald-50 p-4 text-emerald-900">
          <p className="font-semibold">✅ El dueño del sitio ya configuró Mercado Pago</p>
          <p className="mt-1 text-sm">No tenés que hacer nada en este paso.</p>
        </div>
      )}

      {status.kind === 'not_connected' &&
        (status.missingVariables.length > 0 ? (
          <div className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-semibold">Falta un paso del dueño del sitio</p>
            <p className="mt-1">
              Para poder conectar Mercado Pago, quien te pasó este link tiene que cargar en el
              servidor: <code>{status.missingVariables.join(', ')}</code>. Avisale y volvé a este
              paso.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-600">
              <li>Tocá el botón: se abre Mercado Pago.</li>
              <li>Iniciá sesión con tu cuenta (tiene que estar verificada).</li>
              <li>Tocá &quot;Permitir&quot; y vas a volver acá solo.</li>
            </ol>
            <a
              href={START_URL}
              className="flex w-full items-center justify-center rounded-xl bg-sky-500 px-5 py-4 text-base font-bold text-white shadow-lg shadow-sky-200 transition hover:bg-sky-600"
            >
              Conectar con Mercado Pago
            </a>
          </div>
        ))}

      {outcome && outcome !== 'conectado' && <ErrorMessage>{OUTCOME_MESSAGES[outcome]}</ErrorMessage>}

      <div className="flex justify-between gap-3">
        <button type="button" onClick={onBack} className={SECONDARY_BUTTON}>
          Atrás
        </button>
        <button type="button" onClick={onNext} disabled={!isReady} className={PRIMARY_BUTTON}>
          Siguiente
        </button>
      </div>
    </div>
  );
}
