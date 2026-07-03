'use client';

import type { ClickModifiers } from '@/lib/selection';

export type NumberStatus = 'available' | 'selected' | 'reserved' | 'sold';

interface NumberGridProps {
  startNumber: number;
  totalNumbers: number;
  sold: ReadonlySet<number>;
  reserved: ReadonlySet<number>;
  selected: ReadonlySet<number>;
  isTouch: boolean;
  onNumberClick: (n: number, modifiers: ClickModifiers) => void;
}

const STATUS_CLASSES: Record<NumberStatus, string> = {
  available:
    'bg-white text-slate-700 border border-violet-100 shadow-sm hover:border-violet-300 hover:text-violet-700 hover:shadow-md hover:-translate-y-0.5 cursor-pointer',
  selected:
    'bg-gradient-to-br from-violet-600 to-pink-500 text-white border border-transparent shadow-lg shadow-violet-200 scale-[1.06] cursor-pointer',
  reserved:
    'bg-amber-50 text-amber-400 border border-amber-100 cursor-not-allowed',
  sold: 'bg-slate-100 text-slate-300 border border-slate-100 line-through cursor-not-allowed',
};

export function NumberGrid({
  startNumber,
  totalNumbers,
  sold,
  reserved,
  selected,
  isTouch,
  onNumberClick,
}: NumberGridProps) {
  const isDense = totalNumbers > 200;
  const numbers = Array.from({ length: totalNumbers }, (_, i) => startNumber + i);

  const statusOf = (n: number): NumberStatus => {
    if (selected.has(n)) return 'selected';
    if (sold.has(n)) return 'sold';
    if (reserved.has(n)) return 'reserved';
    return 'available';
  };

  return (
    <div
      role="grid"
      aria-label="Números de la rifa"
      className={`grid select-none grid-cols-5 sm:grid-cols-10 ${
        isDense ? 'gap-1 sm:gap-1.5' : 'gap-1.5 sm:gap-2'
      }`}
    >
      {numbers.map((n) => {
        const status = statusOf(n);
        const isDisabled = status === 'sold' || status === 'reserved';
        return (
          <button
            key={n}
            type="button"
            disabled={isDisabled}
            aria-pressed={status === 'selected'}
            aria-label={`Número ${n}${
              status === 'sold'
                ? ', vendido'
                : status === 'reserved'
                  ? ', reservado'
                  : ''
            }`}
            title={
              status === 'sold'
                ? 'Vendido'
                : status === 'reserved'
                  ? 'Reservado (pago en proceso)'
                  : undefined
            }
            onMouseDown={(e) => {
              // Evita que shift+click seleccione texto de la página.
              if (e.shiftKey) e.preventDefault();
            }}
            onClick={(e) =>
              onNumberClick(n, {
                shift: e.shiftKey,
                ctrl: e.ctrlKey || e.metaKey,
                touch: isTouch,
              })
            }
            className={`flex aspect-square items-center justify-center rounded-xl font-semibold transition-all duration-150 ${
              isDense ? 'text-[11px] sm:text-xs' : 'text-sm sm:text-base'
            } ${STATUS_CLASSES[status]}`}
          >
            {n}
          </button>
        );
      })}
    </div>
  );
}
