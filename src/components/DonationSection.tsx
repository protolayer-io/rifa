'use client';

import { useState, type FormEvent } from 'react';
import { formatArs } from '@/lib/money';
import { isValidContact } from '@/lib/validation';

const SUGGESTED = [2000, 5000, 10000];
const MIN_ARS = 100;

interface DonationSectionProps {
  /** La orden creada (mismo formato que una compra) para abrir la ventana de pago. */
  onCreated: (order: unknown) => void;
}

/** "Doná lo que quieras": ayudar sin comprar números. */
export function DonationSection({ onCreated }: DonationSectionProps) {
  const [amount, setAmount] = useState<number | 'other'>(SUGGESTED[1]);
  const [otherAmount, setOtherAmount] = useState('');
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [isAnonymous, setIsAnonymous] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const amountArs = amount === 'other' ? Number(otherAmount.replace(/\D/g, '')) : amount;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!Number.isInteger(amountArs) || amountArs < MIN_ARS) return setError(`Elegí un monto de al menos ${formatArs(MIN_ARS * 100)}`);
    if (!isAnonymous && name.trim().length < 2) return setError('Escribí tu nombre o marcá "Donación anónima"');
    if (contact.trim() && !isValidContact(contact)) return setError('Ingresá un email o teléfono válido');
    setIsSubmitting(true);
    setError(null);
    try {
      const res = await fetch('/api/donations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: name.trim(), contact: contact.trim(), anonymous: isAnonymous, amountArs }),
      });
      const json = await res.json();
      if (!json.ok) return setError(json.error ?? 'Algo salió mal, intentá de nuevo.');
      onCreated(json.data);
    } catch {
      setError('No pudimos conectarnos. Revisá tu conexión e intentá de nuevo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const chip = (selected: boolean) =>
    `rounded-xl px-4 py-2 font-semibold ring-1 transition ${selected ? 'bg-violet-600 text-white ring-violet-600' : 'bg-white text-violet-700 ring-violet-200 hover:bg-violet-50'}`;

  return (
    <section aria-labelledby="dona" className="mx-auto mt-10 max-w-2xl rounded-3xl bg-white/90 p-6 shadow-sm ring-1 ring-violet-100">
      <h2 id="dona" className="text-center text-2xl font-bold text-slate-800">
        Doná lo que quieras
      </h2>
      <p className="mt-1 text-center text-sm text-slate-500">¿Querés ayudar sin comprar números? Elegí un monto y pagá con QR.</p>
      <form onSubmit={submit} className="mt-4 space-y-3 text-sm">
        <div role="group" aria-label="Monto" className="flex flex-wrap justify-center gap-2">
          {SUGGESTED.map((value) => (
            <button key={value} type="button" aria-pressed={amount === value} onClick={() => setAmount(value)} className={chip(amount === value)}>
              {formatArs(value * 100)}
            </button>
          ))}
          <button type="button" aria-pressed={amount === 'other'} onClick={() => setAmount('other')} className={chip(amount === 'other')}>
            Otro
          </button>
        </div>
        {amount === 'other' && (
          <input
            value={otherAmount}
            onChange={(e) => setOtherAmount(e.target.value)}
            inputMode="numeric"
            aria-label="Otro monto en pesos"
            placeholder="Monto en pesos"
            className="mx-auto block w-48 rounded-xl border border-slate-200 px-3 py-2 text-center outline-none focus:border-violet-400"
          />
        )}
        <div className="grid gap-2 sm:grid-cols-2">
          <input value={name} onChange={(e) => setName(e.target.value)} disabled={isAnonymous} maxLength={80} aria-label="Tu nombre (donación)" placeholder="Tu nombre" className="rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-violet-400 disabled:bg-slate-50" />
          <input value={contact} onChange={(e) => setContact(e.target.value)} maxLength={120} aria-label="Email o teléfono (opcional)" placeholder="Email o teléfono (opcional)" className="rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-violet-400" />
        </div>
        <label className="flex items-center justify-center gap-2 text-slate-600">
          <input type="checkbox" checked={isAnonymous} onChange={(e) => setIsAnonymous(e.target.checked)} />
          Donación anónima
        </label>
        {error && (
          <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-center text-rose-700">
            {error}
          </p>
        )}
        <button type="submit" disabled={isSubmitting} className="mx-auto block rounded-xl bg-gradient-to-r from-fuchsia-500 to-pink-500 px-6 py-3 font-bold text-white shadow-lg shadow-pink-500/30 disabled:opacity-50">
          {isSubmitting ? 'Generando QR…' : `Donar ${amountArs >= MIN_ARS ? formatArs(amountArs * 100) : ''}`.trim()}
        </button>
      </form>
    </section>
  );
}
