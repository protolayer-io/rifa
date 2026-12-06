import type { ReactNode } from 'react';

/** Tarjeta de una sección del panel. */
export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-violet-100">
      <h2 className="text-lg font-bold text-slate-800">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

export function Notice({ tone, children }: { tone: 'ok' | 'warn' | 'error'; children: ReactNode }) {
  const styles = {
    ok: 'bg-emerald-50 text-emerald-800',
    warn: 'bg-amber-50 text-amber-900',
    error: 'bg-rose-50 text-rose-700',
  };
  return (
    <p role="status" className={`rounded-lg px-3 py-2 text-sm ${styles[tone]}`}>
      {children}
    </p>
  );
}
