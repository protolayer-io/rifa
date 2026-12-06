'use client';

import { useId, useState, type FormEvent } from 'react';
import { KINDS, methodFields, methodTitle, REGIONS, type PaymentKind, type PaymentMethod, type RegionCode } from '@/lib/payment-methods-types';
import type { TransferSettings } from '@/lib/transfers';
import { Card } from './Card';
import { TransferSettingsForm } from './TransferSettingsForm';

const INPUT = 'mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-200';

interface Draft {
  region: RegionCode;
  kind: PaymentKind;
  holder: string;
  instructions: string;
  fields: Record<string, string>;
}

const EMPTY: Draft = { region: 'AR', kind: 'bank_ar', holder: '', instructions: '', fields: {} };

const toDraft = (m: PaymentMethod): Draft => ({
  region: m.region,
  kind: m.kind,
  holder: m.holder ?? '',
  instructions: m.instructions ?? '',
  fields: { ...m.fields },
});

async function send(url: string, method: string, body?: object) {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return (await res.json()) as { ok: boolean; data?: unknown; error?: string };
  } catch {
    return { ok: false, error: 'Error de conexión. Revisá tu internet e intentá de nuevo.' };
  }
}

function MethodForm({ initial, onSaved, onCancel, editingId }: { initial: Draft; editingId: string | null; onSaved: (m: PaymentMethod) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState<Draft>(initial);
  const id = useId();
  const [error, setError] = useState<string | null>(null);
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    const json = editingId
      ? await send(`/api/admin/payment-methods/${editingId}`, 'PUT', draft)
      : await send('/api/admin/payment-methods', 'POST', draft);
    if (!json.ok) return setError(json.error ?? 'No se pudo guardar');
    onSaved(json.data as PaymentMethod);
  };

  return (
    <form onSubmit={submit} className="space-y-3 rounded-2xl bg-slate-50 p-4 text-sm text-slate-700">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-region`} className="font-medium">País o región</label>
          <select id={`${id}-region`} value={draft.region} onChange={(e) => set({ region: e.target.value as RegionCode })} className={INPUT}>
            {Object.entries(REGIONS).map(([code, r]) => (
              <option key={code} value={code}>
                {r.flag} {r.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={`${id}-kind`} className="font-medium">Medio</label>
          <select id={`${id}-kind`} value={draft.kind} onChange={(e) => set({ kind: e.target.value as PaymentKind })} className={INPUT}>
            {Object.entries(KINDS).map(([code, k]) => (
              <option key={code} value={code}>
                {k.label}
              </option>
            ))}
          </select>
        </div>
      </div>
      {KINDS[draft.kind].fields.map((field) => (
        <label key={field.key} className="block">
          <span className="font-medium">{field.label}</span>
          <input
            value={draft.fields[field.key] ?? ''}
            onChange={(e) => set({ fields: { ...draft.fields, [field.key]: e.target.value } })}
            placeholder={'placeholder' in field ? field.placeholder : undefined}
            maxLength={120}
            className={INPUT}
          />
        </label>
      ))}
      <label className="block">
        <span className="font-medium">Titular (opcional)</span>
        <input value={draft.holder} onChange={(e) => set({ holder: e.target.value })} maxLength={120} className={INPUT} />
      </label>
      <label className="block">
        <span className="font-medium">Instrucciones (opcional)</span>
        <input value={draft.instructions} onChange={(e) => set({ instructions: e.target.value })} maxLength={300} placeholder="Mandá el comprobante por WhatsApp" className={INPUT} />
      </label>
      {error && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-rose-700">
          {error}
        </p>
      )}
      <div className="flex gap-2">
        <button type="submit" className="rounded-xl bg-violet-600 px-4 py-2 font-semibold text-white hover:bg-violet-700">
          {editingId ? 'Guardar medio' : 'Agregar medio'}
        </button>
        <button type="button" onClick={onCancel} className="rounded-xl px-4 py-2 font-medium text-slate-600 hover:bg-slate-100">
          Cancelar
        </button>
      </div>
    </form>
  );
}

/** Panel: cargar los datos para transferir desde otros países. */
export function PaymentMethodsSection({ methods: initial, transfer }: { methods: PaymentMethod[]; transfer: TransferSettings }) {
  const [methods, setMethods] = useState(initial);
  const [editing, setEditing] = useState<{ id: string | null; draft: Draft } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const remove = async (id: string) => {
    if (!confirm('¿Borrar este medio?')) return;
    const json = await send(`/api/admin/payment-methods/${id}`, 'DELETE');
    if (!json.ok) return setError(json.error ?? 'No se pudo borrar');
    setMethods((list) => list.filter((m) => m.id !== id));
  };

  const saved = (method: PaymentMethod) => {
    setMethods((list) => (list.some((m) => m.id === method.id) ? list.map((m) => (m.id === method.id ? method : m)) : [...list, method]));
    setEditing(null);
  };

  return (
    <Card title="Otras formas de ayudar">
      <div className="space-y-3 text-sm">
        <p className="text-slate-600">
          Datos para que te ayuden desde otros países o sin Mercado Pago (transferencia, Pago Móvil, Zelle,
          PayPal…). Se muestran en la página agrupados por país, con un botón para copiar cada dato.
        </p>
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
          Se publica todo lo que cargues. Evitá documentos de identidad o datos que no hagan falta para
          transferir.
        </p>
        {methods.length > 0 && (
          <ul className="space-y-2">
            {methods.map((method) => (
              <li key={method.id} className="flex items-start justify-between gap-3 rounded-xl bg-white p-3 ring-1 ring-violet-100">
                <div>
                  <p className="font-semibold text-slate-700">
                    {REGIONS[method.region].flag} {methodTitle(method)}
                  </p>
                  <p className="text-slate-500">{methodFields(method).map((r) => r.value).join(' · ')}</p>
                </div>
                <div className="flex shrink-0 gap-1">
                  <button type="button" onClick={() => setEditing({ id: method.id, draft: toDraft(method) })} className="rounded-lg px-2 py-1 font-medium text-violet-700 hover:bg-violet-50">
                    Editar
                  </button>
                  <button type="button" onClick={() => remove(method.id)} className="rounded-lg px-2 py-1 font-medium text-rose-600 hover:bg-rose-50">
                    Borrar
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
        {editing ? (
          <MethodForm key={editing.id ?? 'nuevo'} initial={editing.draft} editingId={editing.id} onSaved={saved} onCancel={() => setEditing(null)} />
        ) : (
          <button type="button" onClick={() => setEditing({ id: null, draft: EMPTY })} className="rounded-xl border-2 border-dashed border-violet-200 px-4 py-3 font-semibold text-violet-700 hover:bg-violet-50">
            + Agregar un medio
          </button>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-rose-700">
            {error}
          </p>
        )}
        <TransferSettingsForm initial={transfer} hasMethods={methods.length > 0} />
      </div>
    </Card>
  );
}
