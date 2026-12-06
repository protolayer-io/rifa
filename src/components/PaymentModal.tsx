'use client';

import QRCode from 'qrcode';
import { useEffect, useState, type ReactNode } from 'react';
import { formatArs } from '@/lib/money';
import {
  modalStatusFromApi,
  pollIntervalMs,
  shouldKeepPolling,
  type ModalStatus,
} from '@/lib/payment-status';
import type { PendingOrder } from '@/lib/pending-order';

export type { PendingOrder } from '@/lib/pending-order';

interface PaymentModalProps {
  order: PendingOrder;
  onClose: () => void;
  /** Se llama cada vez que cambia el estado (para refrescar la grilla, etc.). */
  onStatusChange: (status: ModalStatus) => void;
  /** Botones para compartir la rifa, en la pantalla de pago recibido. */
  share?: ReactNode;
}

function secondsUntil(iso: string | null): number {
  if (!iso) return 0;
  return Math.max(0, Math.floor((new Date(iso).getTime() - Date.now()) / 1000));
}

function formatCountdown(totalSeconds: number): string {
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function numbersLabel(numbers: number[]): string {
  if (numbers.length === 0) return 'Donación';
  return numbers.length === 1 ? `Número ${numbers[0]}` : `Números ${numbers.join(', ')}`;
}

export function PaymentModal({ order, onClose, onStatusChange, share }: PaymentModalProps) {
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [status, setStatus] = useState<ModalStatus>('waiting');
  const [secondsLeft, setSecondsLeft] = useState(() => secondsUntil(order.expiresAt));
  const qrContent = order.qrData ?? order.initPoint;

  useEffect(() => {
    if (!qrContent) return;
    let active = true;
    QRCode.toDataURL(qrContent, {
      width: 640,
      margin: 1,
      color: { dark: '#3b0764', light: '#ffffff' },
    })
      .then((url) => active && setQrDataUrl(url))
      .catch(() => active && setQrDataUrl(null));
    return () => {
      active = false;
    };
  }, [qrContent]);

  useEffect(() => {
    if (status !== 'waiting') return;
    const timer = setInterval(() => {
      setSecondsLeft(secondsUntil(order.expiresAt));
    }, 1000);
    return () => clearInterval(timer);
  }, [order.expiresAt, status]);

  useEffect(() => {
    if (!shouldKeepPolling(status, order.expiresAt)) return;
    let active = true;

    const poll = async () => {
      if (!shouldKeepPolling(status, order.expiresAt)) {
        clearInterval(timer);
        return;
      }
      try {
        const res = await fetch(`/api/orders/${order.orderId}/status`);
        const json = await res.json();
        if (!active || !json.ok) return;
        const next = modalStatusFromApi(json.data.status);
        if (next !== status) {
          setStatus(next);
          onStatusChange(next);
        }
      } catch {
        // Error de red transitorio: el próximo poll reintenta.
      }
    };

    poll();
    const timer = setInterval(poll, pollIntervalMs(status));
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, [order.orderId, order.expiresAt, status, onStatusChange]);

  const isLowTime = secondsLeft > 0 && secondsLeft < 120;

  return (
    <div
      className="animate-fade-in fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pago con QR"
    >
      <div className="animate-rise-in relative max-h-[92vh] w-full max-w-md overflow-y-auto rounded-t-3xl bg-white p-6 shadow-2xl sm:rounded-3xl sm:p-8">
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar"
          className="absolute right-4 top-4 flex h-9 w-9 items-center justify-center rounded-full bg-slate-100 text-slate-500 transition hover:bg-slate-200"
        >
          ✕
        </button>

        {status === 'waiting' && (
          <div className="flex flex-col items-center gap-4 text-center">
            {qrContent ? (
              <>
                <h2 className="text-2xl font-bold text-slate-800">Escaneá y pagá</h2>
                <p className="text-sm text-slate-500">
                  {order.qrData ? (
                    <>
                      Escanealo con <strong>cualquier app que pague con QR</strong>: la de tu
                      banco, Mercado Pago u otra billetera virtual.
                    </>
                  ) : (
                    <>
                      Abrí la cámara del celular, escaneá el código y pagá con{' '}
                      <strong>Mercado Pago</strong>.
                    </>
                  )}
                </p>

                <div className="rounded-2xl border-2 border-violet-100 bg-white p-3 shadow-inner">
                  {qrDataUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={qrDataUrl} alt="Código QR para pagar" className="h-64 w-64" />
                  ) : (
                    <div className="flex h-64 w-64 items-center justify-center text-sm text-slate-400">
                      Generando QR…
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <h2 className="text-2xl font-bold text-slate-800">Verificando tu pago</h2>
                <p className="text-sm text-slate-500">
                  Estamos confirmando el pago con Mercado Pago. Puede tardar unos segundos.
                </p>
              </>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2">
              <span className="text-3xl font-extrabold tracking-tight text-slate-800">
                {formatArs(order.totalAmountCents)}
              </span>
              <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold text-violet-700">
                {numbersLabel(order.numbers)}
              </span>
            </div>

            {order.initPoint && (
              <a
                href={order.initPoint}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm font-semibold text-violet-700 transition hover:bg-violet-100"
              >
                ¿Estás desde el celular? Tocá acá para pagar
              </a>
            )}

            <div className="flex w-full items-center justify-between rounded-xl bg-slate-50 px-4 py-3">
              <span className="flex items-center gap-2 text-sm text-slate-600">
                <span className="h-2.5 w-2.5 animate-soft-pulse rounded-full bg-emerald-500" />
                Esperando el pago…
              </span>
              <span
                className={`font-mono text-sm font-bold ${
                  isLowTime ? 'text-rose-600' : 'text-slate-700'
                }`}
              >
                ⏳ {formatCountdown(secondsLeft)}
              </span>
            </div>
            <p className="text-xs text-slate-400">
              Tus números quedan reservados mientras corre el tiempo. Apenas se acredite el
              pago lo vas a ver acá mismo.
            </p>
          </div>
        )}

        {status === 'paid' && (
          <div className="flex flex-col items-center gap-4 py-6 text-center">
            <div className="animate-check-pop flex h-24 w-24 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400 to-teal-500 text-5xl text-white shadow-lg shadow-emerald-200">
              ✓
            </div>
            <h2 className="text-3xl font-extrabold text-slate-800">¡Pago recibido!</h2>
            <p className="text-slate-600">
              {order.numbers.length === 0 ? (
                <>¡Gracias por tu donación! Tu aporte ya llegó.</>
              ) : order.numbers.length === 1 ? (
                <>
                  El número <strong>{order.numbers[0]}</strong> quedó registrado a tu nombre.
                </>
              ) : (
                <>
                  Los números <strong>{order.numbers.join(', ')}</strong> quedaron registrados
                  a tu nombre.
                </>
              )}
            </p>
            {order.numbers.length > 0 && (
              <p className="text-sm text-slate-500">¡Muchísima suerte en el sorteo! 🍀</p>
            )}
            {share && (
              <div className="w-full rounded-2xl bg-violet-50 p-4">
                <p className="mb-3 text-sm font-medium text-slate-700">
                  ¿Querés ayudar un poco más? Compartí la rifa 💜
                </p>
                {share}
              </div>
            )}
            <button
              type="button"
              onClick={onClose}
              className="mt-2 w-full rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 px-4 py-3 font-semibold text-white shadow-lg shadow-violet-200 transition hover:opacity-90"
            >
              Listo
            </button>
          </div>
        )}

        {status === 'conflict' && (
          <StatusNotice
            icon="⚠️"
            iconClassName="bg-amber-100"
            title="Recibimos tu pago"
            buttonLabel="Entendido"
            onClose={onClose}
          >
            Tu reserva había vencido cuando se acreditó el pago y alguno de tus números ya
            no estaba disponible. Los organizadores te van a contactar para resolverlo
            (cambiarlos por otros o devolverte el dinero).
          </StatusNotice>
        )}

        {status === 'cancelled' && (
          <StatusNotice
            icon="✕"
            iconClassName="bg-slate-100 text-slate-500"
            title="La compra fue cancelada"
            buttonLabel="Volver a elegir"
            onClose={onClose}
          >
            Esta reserva fue cancelada por los organizadores. Si ya habías pagado,
            comunicate con ellos.
          </StatusNotice>
        )}

        {status === 'expired' && (
          <StatusNotice
            icon="⏰"
            iconClassName="bg-amber-100"
            title="Se venció la reserva"
            buttonLabel="Volver a elegir"
            onClose={onClose}
          >
            Pasaron los minutos de reserva y no registramos el pago, así que los números
            volvieron a estar disponibles.
            {shouldKeepPolling(status, order.expiresAt) && (
              <> Si ya pagaste, esperá unos minutos en esta pantalla: lo seguimos verificando.</>
            )}
          </StatusNotice>
        )}
      </div>
    </div>
  );
}

interface StatusNoticeProps {
  icon: string;
  iconClassName: string;
  title: string;
  buttonLabel: string;
  onClose: () => void;
  children: React.ReactNode;
}

function StatusNotice({
  icon,
  iconClassName,
  title,
  buttonLabel,
  onClose,
  children,
}: StatusNoticeProps) {
  return (
    <div className="flex flex-col items-center gap-4 py-6 text-center">
      <div
        className={`flex h-24 w-24 items-center justify-center rounded-full text-5xl ${iconClassName}`}
      >
        {icon}
      </div>
      <h2 className="text-2xl font-bold text-slate-800">{title}</h2>
      <p className="text-sm text-slate-500">{children}</p>
      <button
        type="button"
        onClick={onClose}
        className="mt-2 w-full rounded-xl bg-slate-800 px-4 py-3 font-semibold text-white transition hover:bg-slate-700"
      >
        {buttonLabel}
      </button>
    </div>
  );
}
