'use client';

import { lastNumber } from '@/lib/raffle-range';
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { formatArs } from '@/lib/money';
import { isFinalStatus, type ModalStatus } from '@/lib/payment-status';
import {
  clearPendingOrder,
  loadPendingOrder,
  savePendingOrder,
  type PendingOrder,
} from '@/lib/pending-order';
import {
  applyClick,
  EMPTY_SELECTION,
  pruneUnavailable,
  removeNumber,
  type ClickModifiers,
  type SelectionState,
} from '@/lib/selection';
import { isValidContact, isValidName } from '@/lib/validation';
import { NumberGrid } from './NumberGrid';
import { PaymentModal } from './PaymentModal';
import { RaffleGallery } from './RaffleGallery';
import { ShareLinks } from './ShareLinks';
import type { RaffleImage } from '@/lib/images-types';
import type { RaffleStory } from '@/lib/story-types';
import { RaffleStorySection } from './RaffleStorySection';
import type { RaffleDraw } from '@/lib/draw-types';
import { RaffleDrawInfo } from './RaffleDrawInfo';
import type { PaymentMethod } from '@/lib/payment-methods-types';
import { OtherPaymentMethods } from './OtherPaymentMethods';
import { TransferModal, type TransferOrder } from './TransferModal';
import type { RaffleUpdate } from '@/lib/updates-types';
import { RaffleUpdates } from './RaffleUpdates';
import { DonationSection } from './DonationSection';
import type { FundraisingGoal } from '@/lib/goal-types';
import { GoalProgress } from './GoalProgress';

interface RaffleAppProps {
  raffleName: string;
  /** "¿Para qué es?": se muestra bajo el título y va en el mensaje al compartir. */
  raffleDescription?: string | null;
  /** URL pública para compartir (APP_BASE_URL); si falta, la del navegador. */
  shareUrl?: string | null;
  /** Fotos de la causa, en orden (la primera es la principal). */
  images?: RaffleImage[];
  story?: RaffleStory;
  draw?: RaffleDraw;
  /** Ventas cerradas por el sorteo (hora alcanzada o ganador cargado). */
  isSalesClosed?: boolean;
  isDrawToday?: boolean;
  /** "Otras formas de ayudar" (transferencias de otros países, etc.). */
  paymentMethods?: PaymentMethod[];
  /** Ofrecer "Pagar por transferencia u otro medio" en el carrito. */
  isTransferEnabled?: boolean;
  /** Novedades de la causa, de la más nueva a la más vieja. */
  updates?: RaffleUpdate[];
  /** Mostrar "Doná lo que quieras". */
  isDonationEnabled?: boolean;
  goal?: FundraisingGoal;
  /** Lo recaudado (pagadas, manuales y donaciones) para la meta. */
  raisedCents?: number;
  startNumber: number;
  totalNumbers: number;
  unitPriceCents: number;
  reservationMinutes: number;
  maxNumbersPerOrder: number;
  /** `?order=` con el que Mercado Pago vuelve al sitio tras pagar. */
  initialOrderId: string | null;
}

interface GridData {
  sold: number[];
  reserved: number[];
}

const GRID_REFRESH_MS = 10_000;

function subscribeToPointerType(callback: () => void): () => void {
  const mql = window.matchMedia('(pointer: coarse)');
  mql.addEventListener('change', callback);
  return () => mql.removeEventListener('change', callback);
}

function getIsCoarsePointer(): boolean {
  return window.matchMedia('(pointer: coarse)').matches;
}

/** Reconstruye la orden desde la API cuando no está guardada en esta pestaña. */
async function fetchOrderForReturn(orderId: string): Promise<PendingOrder | null> {
  const res = await fetch(`/api/orders/${orderId}/status`);
  const json = await res.json();
  if (!json.ok) return null;
  return {
    orderId: json.data.orderId,
    initPoint: null,
    qrData: null,
    totalAmountCents: json.data.totalAmountCents,
    numbers: json.data.numbers,
    expiresAt: json.data.expiresAt,
  };
}

export function RaffleApp({
  raffleName,
  raffleDescription = null,
  shareUrl = null,
  images = [],
  story = { beneficiaryName: null, beneficiaryAge: null, beneficiaryLocation: null, story: null, highlight: null },
  draw = { prize: null, drawAt: null, drawMethod: null, autoPause: true, winningNumber: null },
  isSalesClosed = false,
  isDrawToday = false,
  paymentMethods = [],
  isTransferEnabled = false,
  updates = [],
  isDonationEnabled = false,
  goal = { goalCents: null, showAmount: true },
  raisedCents = 0,
  startNumber,
  totalNumbers,
  unitPriceCents,
  reservationMinutes,
  maxNumbersPerOrder,
  initialOrderId,
}: RaffleAppProps) {
  const shareButtons = (
    <ShareLinks url={shareUrl} raffleName={raffleName} description={raffleDescription} showUrl={false} />
  );
  const [grid, setGrid] = useState<GridData>({ sold: [], reserved: [] });
  const [selection, setSelection] = useState<SelectionState>(EMPTY_SELECTION);
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [nameTouched, setNameTouched] = useState(false);
  const [contactTouched, setContactTouched] = useState(false);
  const [transferOrder, setTransferOrder] = useState<TransferOrder | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [order, setOrder] = useState<PendingOrder | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isOrderFinished, setIsOrderFinished] = useState(false);
  const isTouch = useSyncExternalStore(subscribeToPointerType, getIsCoarsePointer, () => false);

  const sold = useMemo(() => new Set(grid.sold), [grid.sold]);
  const reserved = useMemo(() => new Set(grid.reserved), [grid.reserved]);
  const selected = useMemo(() => new Set(selection.selected), [selection.selected]);

  const isSelectable = useCallback(
    (n: number) =>
      n >= startNumber &&
      n <= lastNumber(startNumber, totalNumbers) &&
      !sold.has(n) &&
      !reserved.has(n),
    [startNumber, totalNumbers, sold, reserved],
  );

  const refreshGrid = useCallback(async () => {
    try {
      const res = await fetch('/api/numbers');
      const json = await res.json();
      if (!json.ok) return;
      const soldSet = new Set<number>(json.data.sold);
      const reservedSet = new Set<number>(json.data.reserved);
      setGrid({ sold: json.data.sold, reserved: json.data.reserved });
      // Si otro comprador tomó un número que teníamos elegido, lo soltamos.
      setSelection((prev) =>
        pruneUnavailable(prev, (n) => !soldSet.has(n) && !reservedSet.has(n)),
      );
    } catch {
      // Error de red transitorio: el próximo refresh reintenta.
    }
  }, []);

  useEffect(() => {
    const initial = setTimeout(refreshGrid, 0);
    const timer = setInterval(refreshGrid, GRID_REFRESH_MS);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [refreshGrid]);

  // Restaura la compra en curso: al volver de Mercado Pago (?order=) o al
  // recargar la página con un QR pendiente.
  useEffect(() => {
    let active = true;
    const restore = async () => {
      const stored = loadPendingOrder(sessionStorage);
      let restored = stored;
      if (initialOrderId && stored?.orderId !== initialOrderId) {
        restored = await fetchOrderForReturn(initialOrderId).catch(() => null);
      }
      if (initialOrderId) window.history.replaceState(null, '', window.location.pathname);
      if (!active || !restored) return;
      setOrder(restored);
      setIsOrderFinished(false);
      setIsModalOpen(true);
    };
    const timer = setTimeout(restore, 0);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [initialOrderId]);

  const handleNumberClick = useCallback(
    (n: number, modifiers: ClickModifiers) => {
      setSubmitError(null);
      setSelection((prev) => applyClick(prev, n, modifiers, isSelectable));
    },
    [isSelectable],
  );

  const nameValid = isValidName(name);
  const contactValid = isValidContact(contact);
  const isOverLimit = selection.selected.length > maxNumbersPerOrder;
  const canSubmit =
    selection.selected.length > 0 && !isOverLimit && nameValid && contactValid && !isSubmitting;
  const totalAmountCents = unitPriceCents * selection.selected.length;

  const handleSubmit = async (payWith: 'mercadopago' | 'transfer' = 'mercadopago') => {
    if (!canSubmit) return;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          contact: contact.trim(),
          numbers: selection.selected,
          payWith,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setSubmitError(json.error ?? 'Algo salió mal, intentá de nuevo.');
        refreshGrid();
        return;
      }
      if (payWith === 'transfer') {
        setTransferOrder(json.data);
        setSelection(EMPTY_SELECTION);
        refreshGrid();
        return;
      }
      savePendingOrder(sessionStorage, json.data);
      setOrder(json.data);
      setIsOrderFinished(false);
      setIsModalOpen(true);
      setSelection(EMPTY_SELECTION);
      refreshGrid();
    } catch {
      setSubmitError('No pudimos conectarnos. Revisá tu conexión e intentá de nuevo.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // La donación usa el mismo cobro y la misma ventana que una compra.
  const handleDonationCreated = (donation: unknown) => {
    const created = donation as PendingOrder;
    savePendingOrder(sessionStorage, created);
    setOrder(created);
    setIsOrderFinished(false);
    setIsModalOpen(true);
  };

  const handleModalClose = useCallback(() => {
    setIsModalOpen(false);
    if (isOrderFinished) setOrder(null);
    refreshGrid();
  }, [isOrderFinished, refreshGrid]);

  const handleStatusChange = useCallback(
    (status: ModalStatus) => {
      refreshGrid();
      if (isFinalStatus(status)) {
        clearPendingOrder(sessionStorage);
        setIsOrderFinished(true);
      }
    },
    [refreshGrid],
  );

  const soldCount = grid.sold.length;
  const availableCount = totalNumbers - soldCount - grid.reserved.length;
  const soldPercent = Math.round((soldCount / totalNumbers) * 100);
  const hasSelection = selection.selected.length > 0;
  const showPendingBanner = order !== null && !isModalOpen && !isOrderFinished;

  return (
    <div className="flex flex-1 flex-col bg-gradient-to-b from-violet-50 via-white to-rose-50">
      <main
        className={`mx-auto w-full max-w-4xl flex-1 px-4 pt-10 sm:px-6 ${
          hasSelection ? 'pb-[26rem] sm:pb-72' : 'pb-16'
        }`}
      >
        {/* Header */}
        <header className="text-center">
          <h1 className="bg-gradient-to-r from-violet-600 via-fuchsia-500 to-pink-500 bg-clip-text text-5xl font-extrabold tracking-tight text-transparent sm:text-6xl">
            {raffleName}
          </h1>
          <p className="mt-3 text-lg text-slate-600">
            {raffleDescription?.trim() || 'Elegí tus números de la suerte y pagá al instante con QR.'}
          </p>

          <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
            <span className="rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-violet-700 shadow-sm ring-1 ring-violet-100">
              {formatArs(unitPriceCents)} por número
            </span>
            <span className="rounded-full bg-white px-4 py-1.5 text-sm font-medium text-slate-600 shadow-sm ring-1 ring-violet-100">
              {availableCount} de {totalNumbers} disponibles
            </span>
          </div>

          <div className="mx-auto mt-5 max-w-md">
            <div className="h-2.5 overflow-hidden rounded-full bg-violet-100">
              <div
                className="h-full rounded-full bg-gradient-to-r from-violet-500 to-pink-500 transition-all duration-700"
                style={{ width: `${Math.max(soldPercent, soldCount > 0 ? 3 : 0)}%` }}
              />
            </div>
            <p className="mt-1.5 text-xs text-slate-400">{soldPercent}% vendido</p>
          </div>
        </header>

        <GoalProgress goal={goal} raisedCents={raisedCents} />

        <RaffleDrawInfo draw={draw} isSalesClosed={isSalesClosed} isDrawToday={isDrawToday} />
        <RaffleGallery images={images} raffleName={raffleName} />
        <RaffleStorySection story={story} />
        <RaffleUpdates updates={updates} raffleName={raffleName} shareUrl={shareUrl} />

        {showPendingBanner && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-amber-50 px-5 py-4 text-sm text-amber-800 ring-1 ring-amber-200">
            <span>
              Tenés una compra en curso ({order.numbers.length === 1 ? 'número' : 'números'}{' '}
              <strong>{order.numbers.join(', ')}</strong>).
            </span>
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="rounded-xl bg-amber-500 px-4 py-2 font-semibold text-white transition hover:bg-amber-600"
            >
              Ver el pago
            </button>
          </div>
        )}

        {/* Cómo participar */}
        <section hidden={isSalesClosed} className="mt-10 rounded-2xl bg-white/80 p-6 shadow-sm ring-1 ring-violet-100 backdrop-blur">
          <h2 className="text-sm font-bold uppercase tracking-wider text-violet-600">
            ¿Cómo participo?
          </h2>
          <ol className="mt-4 grid gap-4 sm:grid-cols-3">
            {[
              ['1', 'Elegí tus números', 'Tocá los números que quieras de la grilla.'],
              ['2', 'Dejanos tus datos', 'Tu nombre y un email o teléfono para contactarte.'],
              ['3', 'Pagá con el QR', 'Escaneá el código con la app de tu banco o billetera y listo.'],
            ].map(([step, title, detail]) => (
              <li key={step} className="flex items-start gap-3">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-violet-600 to-pink-500 text-sm font-bold text-white">
                  {step}
                </span>
                <div>
                  <p className="font-semibold text-slate-800">{title}</p>
                  <p className="text-sm text-slate-500">{detail}</p>
                </div>
              </li>
            ))}
          </ol>

          <div className="mt-5 rounded-xl bg-violet-50/70 px-4 py-3 text-sm text-slate-600">
            {isTouch ? (
              <>
                💡 <strong>Tip:</strong> tocá los números que quieras — cada toque agrega o
                quita uno de tu selección.
              </>
            ) : (
              <>
                💡 <strong>Tip:</strong> hacé clic en un número y después <kbd>Shift</kbd> +
                clic en otro para seleccionar todo el rango. Con <kbd>Ctrl</kbd> + clic agregás
                o quitás números de a uno.
              </>
            )}
          </div>
        </section>

        {/* Grilla */}
        <section className="mt-8">
          <div className="mb-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs font-medium text-slate-500">
            <span className="flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 rounded-md border border-violet-200 bg-white shadow-sm" />
              Disponible
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 rounded-md bg-gradient-to-br from-violet-600 to-pink-500" />
              Tu selección
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 rounded-md border border-amber-200 bg-amber-50" />
              Reservado
            </span>
            <span className="flex items-center gap-1.5">
              <span className="h-3.5 w-3.5 rounded-md bg-slate-200" />
              Vendido
            </span>
          </div>

          <div className="rounded-2xl bg-white/80 p-4 shadow-sm ring-1 ring-violet-100 backdrop-blur sm:p-6">
            <NumberGrid
              startNumber={startNumber}
              totalNumbers={totalNumbers}
              sold={sold}
              reserved={reserved}
              selected={selected}
              isTouch={isTouch}
              onNumberClick={isSalesClosed ? () => {} : handleNumberClick}
            />
          </div>
        </section>

        {isDonationEnabled && <DonationSection onCreated={handleDonationCreated} />}
        <OtherPaymentMethods methods={paymentMethods} />

        <section
          aria-labelledby="compartir"
          className="mt-8 rounded-2xl bg-gradient-to-r from-violet-50 to-pink-50 p-5 text-center ring-1 ring-violet-100"
        >
          <h2 id="compartir" className="text-lg font-bold text-slate-800">
            Compartí la rifa
          </h2>
          <p className="mt-1 mb-4 text-sm text-slate-600">
            Si no podés participar, compartirla también ayuda 💜
          </p>
          {shareButtons}
        </section>

        <footer className="mt-10 space-y-2 text-center text-xs text-slate-400">
          <p>
            Podés pagar escaneando el QR con la app de tu banco, Mercado Pago o cualquier
            billetera virtual. Los pagos se procesan de forma segura a través de Mercado
            Pago. La reserva de tus números dura {reservationMinutes} minutos.
          </p>
          <p>
            Desarrollado por{' '}
            <a
              href="https://protolayer.io"
              target="_blank"
              rel="noopener noreferrer"
              className="font-semibold text-violet-500 transition hover:text-pink-500"
            >
              ProtoLayer
            </a>{' '}
            · Todos los derechos reservados.
          </p>
        </footer>
      </main>

      {/* Barra de compra */}
      <div
        className={`fixed inset-x-0 bottom-0 z-40 transition-transform duration-300 ${
          hasSelection ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <div className="border-t border-white/10 bg-gradient-to-r from-violet-950 via-purple-950 to-slate-900 shadow-[0_-8px_30px_rgba(76,29,149,0.35)]">
          <div className="mx-auto w-full max-w-4xl px-4 py-4 sm:px-6">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 text-sm font-semibold text-violet-200">
                {selection.selected.length === 1 ? 'Tu número:' : 'Tus números:'}
              </span>
              <div className="flex max-h-16 flex-wrap gap-1.5 overflow-y-auto">
                {selection.selected.map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSelection((prev) => removeNumber(prev, n))}
                    title={`Quitar el ${n}`}
                    className="group flex items-center gap-1 rounded-full bg-gradient-to-r from-violet-500 to-pink-500 py-1 pl-3 pr-2 text-xs font-bold text-white shadow-sm ring-1 ring-white/20 transition hover:opacity-85"
                  >
                    {n}
                    <span className="text-white/70 group-hover:text-white">✕</span>
                  </button>
                ))}
              </div>
              <span className="ml-auto text-lg font-extrabold text-white">
                {formatArs(totalAmountCents)}
              </span>
            </div>

            <p className="mt-3 text-xs font-semibold uppercase tracking-wider text-pink-300">
              Completá tus datos para pagar 👇
            </p>

            <div className="mt-2 grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
              <div>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  onBlur={() => setNameTouched(true)}
                  placeholder="Tu nombre *"
                  aria-label="Tu nombre"
                  autoComplete="name"
                  className={`w-full rounded-xl border-2 bg-white px-4 py-3 text-sm font-medium text-slate-800 shadow-lg shadow-black/20 outline-none transition placeholder:text-slate-400 focus:border-pink-400 focus:ring-2 focus:ring-pink-400/40 ${
                    nameTouched && !nameValid ? 'border-rose-400' : 'border-transparent'
                  }`}
                />
                {nameTouched && !nameValid && (
                  <p className="mt-1 text-xs font-medium text-rose-300">
                    Contanos tu nombre completo.
                  </p>
                )}
              </div>
              <div>
                <input
                  type="text"
                  value={contact}
                  onChange={(e) => setContact(e.target.value)}
                  onBlur={() => setContactTouched(true)}
                  placeholder="Email o teléfono *"
                  aria-label="Email o teléfono"
                  autoComplete="email"
                  inputMode="email"
                  className={`w-full rounded-xl border-2 bg-white px-4 py-3 text-sm font-medium text-slate-800 shadow-lg shadow-black/20 outline-none transition placeholder:text-slate-400 focus:border-pink-400 focus:ring-2 focus:ring-pink-400/40 ${
                    contactTouched && !contactValid ? 'border-rose-400' : 'border-transparent'
                  }`}
                />
                {contactTouched && !contactValid && (
                  <p className="mt-1 text-xs font-medium text-rose-300">
                    Ingresá un email o un teléfono válido.
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => handleSubmit()}
                disabled={!canSubmit}
                className="rounded-xl bg-gradient-to-r from-fuchsia-500 to-pink-500 px-6 py-3 text-sm font-bold text-white shadow-lg shadow-pink-500/40 transition enabled:hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {isSubmitting ? 'Generando QR…' : 'Ir a pagar'}
              </button>
              {isTransferEnabled && (
                <button
                  type="button"
                  onClick={() => handleSubmit('transfer')}
                  disabled={!canSubmit}
                  className="rounded-xl px-4 py-3 text-sm font-semibold text-white ring-1 ring-white/40 transition enabled:hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Pagar por transferencia u otro medio
                </button>
              )}
            </div>

            {isOverLimit && (
              <p className="mt-2 rounded-lg bg-amber-400/20 px-3 py-2 text-sm font-medium text-amber-200">
                Podés comprar hasta {maxNumbersPerOrder} números por vez. Quitá{' '}
                {selection.selected.length - maxNumbersPerOrder} para continuar.
              </p>
            )}

            {submitError && (
              <p className="mt-2 rounded-lg bg-rose-500/20 px-3 py-2 text-sm font-medium text-rose-200">
                {submitError}
              </p>
            )}
          </div>
        </div>
      </div>

      {transferOrder && (
        <TransferModal order={transferOrder} methods={paymentMethods} onClose={() => setTransferOrder(null)} />
      )}

      {order && isModalOpen && (
        <PaymentModal
          order={order}
          onClose={handleModalClose}
          onStatusChange={handleStatusChange}
          share={shareButtons}
        />
      )}
    </div>
  );
}
