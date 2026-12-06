'use client';

import { useState, useSyncExternalStore } from 'react';

const noSubscribe = () => () => {};
const browserOrigin = () => window.location.origin;
const serverOrigin = () => '';

interface ShareLinksProps {
  /** URL pública; si no se conoce, se usa la del navegador. */
  url: string | null;
  raffleName: string;
}

/** "Copiar link" y "Compartir por WhatsApp". */
export function ShareLinks({ url, raffleName }: ShareLinksProps) {
  const [copied, setCopied] = useState(false);
  const origin = useSyncExternalStore(noSubscribe, browserOrigin, serverOrigin);
  const shareUrl = url ?? origin;
  const whatsapp = `https://wa.me/?text=${encodeURIComponent(
    `¡Participá de ${raffleName}! Elegí tus números acá: ${shareUrl}`,
  )}`;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="space-y-2">
      <p className="break-all rounded-xl bg-white px-3 py-2 font-mono text-sm text-slate-700 ring-1 ring-violet-100">
        {shareUrl}
      </p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={copy}
          className="rounded-xl bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700"
        >
          {copied ? '¡Copiado!' : 'Copiar link'}
        </button>
        <a
          href={whatsapp}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-xl bg-emerald-500 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600"
        >
          Compartir por WhatsApp
        </a>
      </div>
    </div>
  );
}
