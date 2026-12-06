'use client';

import { useEffect } from 'react';
import { formatArs } from '@/lib/money';
import type { PaymentMethod } from '@/lib/payment-methods-types';
import { OtherPaymentMethods } from './OtherPaymentMethods';

export interface TransferOrder {
  orderId: string;
  orderCode: string;
  receiptUrl: string | null;
  totalAmountCents: number;
  numbers: number[];
  expiresAt: string;
}

const formatExpiry = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', {
    dateStyle: 'full',
    timeStyle: 'short',
    hourCycle: 'h23',
    timeZone: 'America/Argentina/Buenos_Aires',
  }).format(new Date(iso));

/** Reserva por transferencia: datos para pagar y cómo mandar el comprobante. */
export function TransferModal({ order, methods, onClose }: { order: TransferOrder; methods: PaymentMethod[]; onClose: () => void }) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 backdrop-blur-sm sm:items-center sm:p-4" role="dialog" aria-modal="true" aria-labelledby="transfer-title">
      <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl">
        <h2 id="transfer-title" className="text-xl font-bold text-slate-800">
          ⏳ Números reservados: esperando tu pago
        </h2>
        <p className="mt-2 text-slate-600">
          {order.numbers.length === 1 ? 'Tu número' : 'Tus números'}: <strong>{order.numbers.join(', ')}</strong> — total{' '}
          <strong>{formatArs(order.totalAmountCents)}</strong>.
        </p>
        <p className="mt-1 text-slate-600">
          Código de tu orden: <strong className="font-mono text-lg tracking-wider text-violet-700">{order.orderCode}</strong>
        </p>
        <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900">
          Pagá por alguno de estos medios y mandá el comprobante con el código. La reserva vence el{' '}
          <strong>{formatExpiry(order.expiresAt)}</strong> (hora de Argentina): si no se confirma antes, los
          números se liberan.
        </p>
        {order.receiptUrl && (
          <a
            href={order.receiptUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 block rounded-xl bg-emerald-500 px-4 py-3 text-center font-semibold text-white hover:bg-emerald-600"
          >
            Mandar el comprobante por WhatsApp
          </a>
        )}
        <OtherPaymentMethods methods={methods} />
        <button type="button" onClick={onClose} className="mt-6 w-full rounded-xl px-4 py-3 font-semibold text-slate-600 ring-1 ring-slate-200 hover:bg-slate-50">
          Cerrar
        </button>
      </div>
    </div>
  );
}
