'use client';

import { useState } from 'react';

/** Copia un valor al portapapeles y avisa "¡Copiado!" un momento. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [isCopied, setIsCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // Sin permiso de portapapeles: el dato igual queda visible para copiarlo a mano.
    }
  };
  return (
    <button
      type="button"
      onClick={copy}
      aria-label={`Copiar ${label}`}
      className="shrink-0 rounded-lg px-2 py-1 text-xs font-semibold text-violet-700 ring-1 ring-violet-200 hover:bg-violet-50"
    >
      {isCopied ? '¡Copiado!' : 'Copiar'}
    </button>
  );
}
