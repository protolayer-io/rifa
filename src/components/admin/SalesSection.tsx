'use client';

import { useState } from 'react';
import { ShareLinks } from '../ShareLinks';
import { Card, Notice } from './Card';
import { DonationsToggle } from './DonationsToggle';

interface SalesSectionProps {
  isPublished: boolean;
  raffleName: string;
  shareUrl: string | null;
  description?: string | null;
  isDonationEnabled?: boolean;
}

/** Estado de las ventas (pausar / reanudar) y link para compartir. */
export function SalesSection({
  isPublished,
  raffleName,
  shareUrl,
  description = null,
  isDonationEnabled = true,
}: SalesSectionProps) {
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const toggle = async () => {
    if (isPublished && !confirm('¿Pausar las ventas? La página va a mostrar que la rifa está en preparación.')) {
      return;
    }
    setIsSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/publish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ published: !isPublished }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? 'No se pudo cambiar el estado');
        return;
      }
      window.location.reload();
    } catch {
      setError('Error de conexión. Revisá tu internet e intentá de nuevo.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card title="Ventas">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-slate-700">
          {isPublished ? (
            <>🟢 <strong>Abiertas:</strong> la gente puede comprar números.</>
          ) : (
            <>⏸️ <strong>Pausadas:</strong> la página muestra que la rifa está en preparación.</>
          )}
        </p>
        <button
          type="button"
          onClick={toggle}
          disabled={isSaving}
          className="rounded-xl bg-slate-800 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
        >
          {isPublished ? 'Pausar ventas' : 'Reanudar ventas'}
        </button>
      </div>
      {error && (
        <div className="mt-3">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      <DonationsToggle initial={isDonationEnabled} />
      <div className="mt-5">
        <p className="mb-2 text-sm font-medium text-slate-700">Link para compartir</p>
        <ShareLinks url={shareUrl} raffleName={raffleName} description={description} />
      </div>
    </Card>
  );
}
