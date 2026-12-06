'use client';

import { useState, useSyncExternalStore } from 'react';
import { buildShareMessage, whatsappShareUrl } from '@/lib/share';

const noSubscribe = () => () => {};
const browserOrigin = () => window.location.origin;
const serverOrigin = () => '';
const browserCanShare = () => typeof navigator.share === 'function';
const serverCanShare = () => false;

interface ShareLinksProps {
  /** URL pública; si no se conoce, se usa la del navegador. */
  url: string | null;
  raffleName: string;
  description?: string | null;
  /** Mostrar el link en una caja (panel). En la página pública alcanza con los botones. */
  showUrl?: boolean;
}

/** "Copiar link", "Compartir por WhatsApp" y, en celulares, "Compartir…". */
export function ShareLinks({ url, raffleName, description = null, showUrl = true }: ShareLinksProps) {
  const [copied, setCopied] = useState(false);
  const origin = useSyncExternalStore(noSubscribe, browserOrigin, serverOrigin);
  const canShare = useSyncExternalStore(noSubscribe, browserCanShare, serverCanShare);
  const shareUrl = url ?? origin;
  const message = buildShareMessage({ raffleName, description, url: shareUrl });

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const shareNative = async () => {
    try {
      await navigator.share({ title: raffleName, text: message });
    } catch {
      // Cancelado por la persona: no hay nada que hacer.
    }
  };

  return (
    <div className="space-y-2">
      {showUrl && (
        <p className="break-all rounded-xl bg-white px-3 py-2 font-mono text-sm text-slate-700 ring-1 ring-violet-100">
          {shareUrl}
        </p>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        <a
          href={whatsappShareUrl(message)}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600"
        >
          Compartir por WhatsApp
        </a>
        <button
          type="button"
          onClick={copy}
          className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700"
        >
          {copied ? '¡Copiado!' : 'Copiar link'}
        </button>
        {canShare && (
          <button
            type="button"
            onClick={shareNative}
            className="rounded-xl bg-white px-4 py-2 text-sm font-semibold text-violet-700 ring-1 ring-violet-200 hover:bg-violet-50"
          >
            Compartir…
          </button>
        )}
      </div>
    </div>
  );
}
