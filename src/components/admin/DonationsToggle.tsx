'use client';

import { useState } from 'react';

/** Activar o desactivar "Doná lo que quieras" en la página. */
export function DonationsToggle({ initial }: { initial: boolean }) {
  const [enabled, setEnabled] = useState(initial);
  const [error, setError] = useState<string | null>(null);

  const toggle = async (value: boolean) => {
    setEnabled(value);
    setError(null);
    try {
      const res = await fetch('/api/admin/donations', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: value }),
      });
      const json = await res.json();
      if (!json.ok) throw new Error(json.error);
    } catch {
      setEnabled(!value);
      setError('No se pudo guardar. Probá de nuevo.');
    }
  };

  return (
    <div className="mt-4 text-sm text-slate-700">
      <label className="flex items-start gap-2">
        <input type="checkbox" checked={enabled} onChange={(e) => toggle(e.target.checked)} className="mt-1" />
        <span>
          <strong>&quot;Doná lo que quieras&quot;:</strong> la gente puede aportar sin comprar números. Suma a lo
          recaudado y se ve como 💝 Donación en las órdenes.
        </span>
      </label>
      {error && <p className="mt-1 text-rose-600">{error}</p>}
    </div>
  );
}
