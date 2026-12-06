'use client';

import { useState, type FormEvent } from 'react';
import type { FundraisingGoal } from '@/lib/goal-types';

const INPUT = 'mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-200';

/** Meta de recaudación (asistente y panel). */
export function GoalForm({ initial }: { initial: FundraisingGoal }) {
  const [goal, setGoal] = useState(initial.goalCents === null ? '' : String(initial.goalCents / 100));
  const [showAmount, setShowAmount] = useState(initial.showAmount);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const digits = goal.replace(/\D/g, '');
    try {
      const res = await fetch('/api/admin/goal', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goalArs: digits ? Number(digits) : null, showAmount }),
      });
      const json = await res.json();
      setMessage(json.ok ? { ok: true, text: digits ? '✅ Meta guardada. Ya se ve en la página.' : '✅ Meta borrada.' } : { ok: false, text: json.error ?? 'No se pudo guardar' });
    } catch {
      setMessage({ ok: false, text: 'Error de conexión. Revisá tu internet e intentá de nuevo.' });
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3 text-sm text-slate-700">
      <label className="block">
        <span className="font-medium">Meta de recaudación en pesos (opcional)</span>
        <input value={goal} onChange={(e) => setGoal(e.target.value)} inputMode="numeric" placeholder="500.000" className={INPUT} />
        <span className="text-xs text-slate-400">
          Suma las ventas, las transferencias confirmadas y las donaciones. Dejala vacía para no mostrar meta.
        </span>
      </label>
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={showAmount} onChange={(e) => setShowAmount(e.target.checked)} className="mt-1" />
        <span>Mostrar el monto recaudado (si no, solo el porcentaje)</span>
      </label>
      {message && (
        <p role="status" className={`rounded-lg px-3 py-2 ${message.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'}`}>
          {message.text}
        </p>
      )}
      <button type="submit" className="rounded-xl bg-violet-600 px-4 py-2 font-semibold text-white hover:bg-violet-700">
        Guardar meta
      </button>
    </form>
  );
}
