'use client';

import { useState, type FormEvent } from 'react';
import { DRAW_LIMITS, isoToLocalInput, type RaffleDraw } from '@/lib/draw-types';

const INPUT = 'mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-200';

type Message = { ok: boolean; text: string } | null;

async function put(url: string, body: object): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  try {
    const res = await fetch(url, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    return await res.json();
  } catch {
    return { ok: false, error: 'Error de conexión. Revisá tu internet e intentá de nuevo.' };
  }
}

function StatusMessage({ message }: { message: Message }) {
  if (!message) return null;
  return (
    <p role="status" className={`rounded-lg px-3 py-2 ${message.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'}`}>
      {message.text}
    </p>
  );
}

/** Premio, fecha y forma del sorteo (asistente y panel). */
export function DrawForm({ initial }: { initial: RaffleDraw }) {
  const [prize, setPrize] = useState(initial.prize ?? '');
  const [drawAt, setDrawAt] = useState(initial.drawAt ? isoToLocalInput(initial.drawAt) : '');
  const [drawMethod, setDrawMethod] = useState(initial.drawMethod ?? '');
  const [autoPause, setAutoPause] = useState(initial.autoPause);
  const [message, setMessage] = useState<Message>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const json = await put('/api/admin/draw', { prize, drawAt, drawMethod, autoPause });
    setMessage(json.ok ? { ok: true, text: '✅ Sorteo guardado. Ya se ve en la página.' } : { ok: false, text: json.error ?? 'No se pudo guardar' });
  };

  return (
    <form onSubmit={submit} className="space-y-3 text-sm text-slate-700">
      <label className="block">
        <span className="font-medium">Premio</span>
        <input value={prize} onChange={(e) => setPrize(e.target.value)} maxLength={DRAW_LIMITS.prize} placeholder="Una bicicleta rodado 26" className={INPUT} />
      </label>
      <label className="block">
        <span className="font-medium">Fecha y hora del sorteo (hora de Argentina)</span>
        <input type="datetime-local" value={drawAt} onChange={(e) => setDrawAt(e.target.value)} className={INPUT} />
      </label>
      <label className="block">
        <span className="font-medium">Cómo se sortea</span>
        <input value={drawMethod} onChange={(e) => setDrawMethod(e.target.value)} maxLength={DRAW_LIMITS.method} placeholder="Con la Lotería Nacional nocturna" className={INPUT} />
      </label>
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={autoPause} onChange={(e) => setAutoPause(e.target.checked)} className="mt-1" />
        <span>Cerrar las ventas solas a la hora del sorteo</span>
      </label>
      <StatusMessage message={message} />
      <button type="submit" className="rounded-xl bg-violet-600 px-4 py-2 font-semibold text-white hover:bg-violet-700">
        Guardar sorteo
      </button>
    </form>
  );
}

interface WinnerState {
  number: number;
  buyerName: string;
  buyerContact: string;
}

/** Cargar el número ganador: el panel muestra a quién contactar. */
export function WinnerForm({ initial }: { initial: WinnerState | null }) {
  const [number, setNumber] = useState(initial?.number.toString() ?? '');
  const [winner, setWinner] = useState<WinnerState | null>(initial);
  const [message, setMessage] = useState<Message>(null);

  const save = async (value: number | null) => {
    if (value !== null && !confirm(`¿Publicar el ${value} como número ganador? Se cierran las ventas.`)) return;
    const json = await put('/api/admin/draw/winner', { number: value });
    if (!json.ok) return setMessage({ ok: false, text: json.error ?? 'No se pudo guardar' });
    setWinner(json.data as WinnerState | null);
    setMessage({ ok: true, text: value === null ? 'Ganador borrado.' : '🎉 Ganador publicado en la página.' });
    if (value === null) setNumber('');
  };

  return (
    <div className="space-y-3 text-sm text-slate-700">
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const value = Number(number);
          if (!number.trim() || !Number.isInteger(value)) return setMessage({ ok: false, text: 'Escribí el número ganador' });
          void save(value);
        }}
        className="flex flex-wrap items-end gap-2"
      >
        <label className="block">
          <span className="font-medium">Número ganador</span>
          <input value={number} onChange={(e) => setNumber(e.target.value)} inputMode="numeric" className={`${INPUT} w-32`} />
        </label>
        <button type="submit" className="rounded-xl bg-amber-500 px-4 py-2 font-semibold text-white hover:bg-amber-600">
          Publicar ganador
        </button>
        {winner && (
          <button type="button" onClick={() => save(null)} className="rounded-xl px-3 py-2 font-medium text-rose-600 hover:bg-rose-50">
            Borrar ganador
          </button>
        )}
      </form>
      {winner && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
          Lo compró <strong>{winner.buyerName}</strong> — contacto: <strong>{winner.buyerContact}</strong>. Los datos
          del ganador no se muestran en la página pública.
        </p>
      )}
      <StatusMessage message={message} />
    </div>
  );
}
