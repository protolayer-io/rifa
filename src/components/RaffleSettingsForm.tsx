'use client';

import { useMemo, useState, type FormEvent } from 'react';
import { formatArs } from '@/lib/money';
import { sampleNumbers } from '@/lib/raffle-range';
import type { RaffleSettings } from '@/lib/settings';
import {
  formFromSettings,
  parseSettingsForm,
  type SettingsField,
  type SettingsForm,
} from '@/lib/settings-form';
import { ErrorMessage, INPUT_CLASS, PRIMARY_BUTTON, SECONDARY_BUTTON } from './setup/fields';

interface RaffleSettingsFormProps {
  initial: RaffleSettings | null;
  submitLabel: string;
  onSaved: (settings: RaffleSettings) => void;
  onBack?: () => void;
}

interface FieldDef {
  field: SettingsField;
  label: string;
  help: string;
  inputMode?: 'numeric' | 'decimal';
  multiline?: boolean;
}

const MAIN_FIELDS: FieldDef[] = [
  { field: 'raffleName', label: 'Nombre de la rifa', help: 'Así se va a ver el título de la página.' },
  {
    field: 'raffleDescription',
    label: '¿Para qué es? (opcional)',
    help: 'Contale a la gente a qué se destina lo recaudado.',
    multiline: true,
  },
  {
    field: 'pricePerNumberArs',
    label: 'Valor de cada número',
    help: 'En pesos. Ej: 1500',
    inputMode: 'decimal',
  },
  {
    field: 'totalNumbers',
    label: 'Cantidad de números',
    help: '¿Cuántos números vas a vender?',
    inputMode: 'numeric',
  },
  {
    field: 'startNumber',
    label: 'Número inicial',
    help: 'Normalmente 1. Si querés que empiece en 100, poné 100.',
    inputMode: 'numeric',
  },
];

const ADVANCED_FIELDS: FieldDef[] = [
  {
    field: 'reservationMinutes',
    label: 'Minutos de reserva',
    help: 'Cuánto tiempo se guarda un número mientras la persona paga.',
    inputMode: 'numeric',
  },
  {
    field: 'maxNumbersPerOrder',
    label: 'Máximo de números por compra',
    help: 'Para que nadie se lleve todos de una vez.',
    inputMode: 'numeric',
  },
];

/** Datos de la rifa con validación y vista previa en vivo (asistente y panel). */
export function RaffleSettingsForm({ initial, submitLabel, onSaved, onBack }: RaffleSettingsFormProps) {
  const [form, setForm] = useState<SettingsForm>(() => formFromSettings(initial));
  const [touched, setTouched] = useState<Partial<Record<SettingsField, boolean>>>({});
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const parsed = useMemo(() => parseSettingsForm(form), [form]);

  const errorFor = (field: SettingsField) =>
    submitted || touched[field] ? parsed.errors[field] : undefined;

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitted(true);
    if (!parsed.input || isSaving) return;
    setIsSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(parsed.input),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? 'No se pudo guardar');
        return;
      }
      onSaved(json.data);
    } catch {
      setError('Error de conexión. Revisá tu internet e intentá de nuevo.');
    } finally {
      setIsSaving(false);
    }
  };

  const renderField = ({ field, label, help, inputMode, multiline }: FieldDef) => {
    const fieldError = errorFor(field);
    const props = {
      id: `settings-${field}`,
      value: form[field],
      onChange: (e: { target: { value: string } }) =>
        setForm((prev) => ({ ...prev, [field]: e.target.value })),
      onBlur: () => setTouched((prev) => ({ ...prev, [field]: true })),
      'aria-invalid': Boolean(fieldError),
      'aria-describedby': `settings-${field}-help`,
      className: INPUT_CLASS,
    };
    return (
      <div key={field}>
        <label htmlFor={props.id} className="block text-sm font-medium text-slate-700">
          {label}
        </label>
        {multiline ? (
          <textarea {...props} rows={2} />
        ) : (
          <input {...props} type="text" inputMode={inputMode} autoComplete="off" />
        )}
        <span id={`settings-${field}-help`} className="mt-1 block text-xs text-slate-500">
          {fieldError ? <span className="text-rose-600">{fieldError}</span> : help}
        </span>
      </div>
    );
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {MAIN_FIELDS.map(renderField)}

      <div
        aria-live="polite"
        className="rounded-2xl bg-violet-50 p-4 text-sm text-violet-900"
        data-testid="settings-preview"
      >
        {parsed.range ? (
          <>
            <p>
              Tus números van del <strong>{parsed.range.first}</strong> al{' '}
              <strong>{parsed.range.last}</strong>.
            </p>
            {parsed.maxRevenueCents !== null && (
              <p className="mt-1">
                Recaudación máxima si se venden todos:{' '}
                <strong>{formatArs(parsed.maxRevenueCents)}</strong>
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-1.5" aria-hidden="true">
              {sampleNumbers(parsed.range.first, parsed.range.total).map(
                (n, i) =>
                  n === null ? (
                    <span key={`gap-${i}`} className="px-1 text-violet-400">
                      …
                    </span>
                  ) : (
                    <span
                      key={n}
                      className="flex h-9 min-w-9 items-center justify-center rounded-lg bg-white px-1.5 text-xs font-semibold text-violet-700 ring-1 ring-violet-200"
                    >
                      {n}
                    </span>
                  ),
              )}
            </div>
          </>
        ) : (
          <p>Completá la cantidad y el número inicial para ver tus números.</p>
        )}
      </div>

      <details className="rounded-2xl border border-slate-100 p-4">
        <summary className="cursor-pointer text-sm font-semibold text-slate-700">
          Opciones avanzadas
        </summary>
        <div className="mt-4 space-y-4">{ADVANCED_FIELDS.map(renderField)}</div>
      </details>

      {error && <ErrorMessage>{error}</ErrorMessage>}

      <div className={`flex ${onBack ? 'justify-between' : 'justify-end'} gap-3`}>
        {onBack && (
          <button type="button" onClick={onBack} className={SECONDARY_BUTTON}>
            Atrás
          </button>
        )}
        <button type="submit" disabled={isSaving} className={PRIMARY_BUTTON}>
          {isSaving ? 'Guardando…' : submitLabel}
        </button>
      </div>
    </form>
  );
}
