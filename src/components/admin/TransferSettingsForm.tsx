'use client';

import { useState, type FormEvent } from 'react';
import type { TransferSettings } from '@/lib/transfers';

const INPUT = 'mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-200';

/** Reservas pagadas por transferencia: activar, cuánto duran y a dónde va el comprobante. */
export function TransferSettingsForm({ initial, hasMethods }: { initial: TransferSettings; hasMethods: boolean }) {
  const [enabled, setEnabled] = useState(initial.enabled);
  const [hours, setHours] = useState(String(initial.reservationHours));
  const [whatsapp, setWhatsapp] = useState(initial.receiptWhatsapp ? `+${initial.receiptWhatsapp}` : '');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const res = await fetch('/api/admin/transfers', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled, reservationHours: Number(hours), receiptWhatsapp: whatsapp }),
      });
      const json = await res.json();
      setMessage(json.ok ? { ok: true, text: '✅ Guardado.' } : { ok: false, text: json.error ?? 'No se pudo guardar' });
    } catch {
      setMessage({ ok: false, text: 'Error de conexión. Revisá tu internet e intentá de nuevo.' });
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3 border-t border-slate-100 pt-4 text-sm text-slate-700">
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} className="mt-1" />
        <span>
          <strong>Reservar números pagando por transferencia.</strong> En el carrito aparece &quot;Pagar por
          transferencia u otro medio&quot;: los números quedan reservados hasta que confirmes el pago en la tabla
          de órdenes.
        </span>
      </label>
      {enabled && !hasMethods && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">Cargá al menos un medio arriba para que aparezca la opción.</p>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="font-medium">Horas de reserva</span>
          <input value={hours} onChange={(e) => setHours(e.target.value)} inputMode="numeric" className={INPUT} />
        </label>
        <label className="block">
          <span className="font-medium">WhatsApp para el comprobante (opcional)</span>
          <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} placeholder="+54 9 11 5555-6666" inputMode="tel" className={INPUT} />
        </label>
      </div>
      {message && (
        <p role="status" className={`rounded-lg px-3 py-2 ${message.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'}`}>
          {message.text}
        </p>
      )}
      <button type="submit" className="rounded-xl bg-violet-600 px-4 py-2 font-semibold text-white hover:bg-violet-700">
        Guardar reservas por transferencia
      </button>
    </form>
  );
}
