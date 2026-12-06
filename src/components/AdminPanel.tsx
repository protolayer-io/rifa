'use client';

import { useCallback, useEffect, useState } from 'react';
import type { AdminStats } from '@/lib/admin-stats';
import { formatArs } from '@/lib/money';
import { MANUAL_PAYMENT_ID, type Order, type OrderStatus } from '@/lib/orders';
import { parseNumbersInput } from '@/lib/parse-numbers';
import type { MpOutcome, MpStatus } from '@/lib/mp-status';
import type { RaffleSettings } from '@/lib/settings';
import type { RaffleImage } from '@/lib/images-types';
import type { RaffleStory } from '@/lib/story-types';
import { ImagesSection } from './admin/ImagesSection';
import { StorySection } from './admin/StorySection';
import type { RaffleDraw } from '@/lib/draw-types';
import { DrawSection } from './admin/DrawSection';
import type { PaymentMethod } from '@/lib/payment-methods-types';
import { PaymentMethodsSection } from './admin/PaymentMethodsSection';
import type { TransferSettings } from '@/lib/transfers';
import type { RaffleUpdate } from '@/lib/updates-types';
import { UpdatesSection } from './admin/UpdatesSection';
import type { FundraisingGoal } from '@/lib/goal-types';
import { GoalSection } from './admin/GoalSection';

type Winner = { number: number; buyerName: string; buyerContact: string };
import { MercadoPagoSection } from './admin/MercadoPagoSection';
import { PasswordSection } from './admin/PasswordSection';
import { RaffleSettingsSection } from './admin/RaffleSettingsSection';
import { SalesSection } from './admin/SalesSection';

interface AdminData {
  stats: AdminStats;
  orders: Order[];
}

const REFRESH_MS = 10_000;
const LOGIN_PATH = '/admin/login';

const STATUS_BADGES: Record<OrderStatus, { label: string; className: string }> = {
  paid: { label: 'Pagada', className: 'bg-emerald-100 text-emerald-700' },
  pending: { label: 'Pendiente', className: 'bg-amber-100 text-amber-700' },
  expired: { label: 'Expirada', className: 'bg-slate-100 text-slate-500' },
  cancelled: { label: 'Cancelada', className: 'bg-slate-100 text-slate-500' },
  conflict: { label: '⚠ Conflicto', className: 'bg-rose-100 text-rose-700' },
};

interface AdminPanelProps {
  raffleName?: string;
  /** Recién publicada desde el asistente: mostrar la bienvenida. */
  isWelcome?: boolean;
  shareUrl?: string | null;
  settings?: RaffleSettings | null;
  mpStatus?: MpStatus;
  mpOutcome?: MpOutcome;
  /** False si entró el dueño con ADMIN_KEY (no hay contraseña que cambiar). */
  canChangePassword?: boolean;
  images?: RaffleImage[];
  story?: RaffleStory;
  draw?: RaffleDraw;
  winner?: Winner | null;
  paymentMethods?: PaymentMethod[];
  transfer?: TransferSettings;
  updates?: RaffleUpdate[];
  isDonationEnabled?: boolean;
  goal?: FundraisingGoal;
}

export function AdminPanel({
  raffleName = 'Rifa Solidaria',
  isWelcome = false,
  shareUrl = null,
  settings = null,
  mpStatus = { kind: 'not_connected', missingVariables: [], oauthAvailable: false },
  mpOutcome = null,
  canChangePassword = false,
  images = [],
  story = { beneficiaryName: null, beneficiaryAge: null, beneficiaryLocation: null, story: null, highlight: null },
  draw = { prize: null, drawAt: null, drawMethod: null, autoPause: true, winningNumber: null },
  winner = null,
  paymentMethods = [],
  transfer = { enabled: false, reservationHours: 24, receiptWhatsapp: null },
  updates = [],
  isDonationEnabled = true,
  goal = { goalCents: null, showAmount: true },
}: AdminPanelProps) {
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Separado de `error`: el refresco periódico lo limpia y este no debe perderse.
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [isDownloadingBackup, setIsDownloadingBackup] = useState(false);
  const [manualNumbers, setManualNumbers] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualContact, setManualContact] = useState('');
  const [manualStatus, setManualStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [isSavingManual, setIsSavingManual] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/orders');
      const json = await res.json();
      if (!json.ok) {
        // La sesión venció o se cerró desde otro lado: volver al login.
        if (res.status === 401) {
          window.location.assign(LOGIN_PATH);
          return;
        }
        setError(json.error);
        return;
      }
      setError(null);
      setData(json.data);
    } catch {
      setError('Error de conexión');
    }
  }, []);

  useEffect(() => {
    const initial = setTimeout(load, 0);
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [load]);

  const handleLogout = async () => {
    await fetch('/api/admin/logout', { method: 'POST' }).catch(() => null);
    window.location.assign(LOGIN_PATH);
  };

  const handleManualSale = async () => {
    if (isSavingManual) return;
    const { numbers, invalid } = parseNumbersInput(manualNumbers);
    if (invalid.length > 0) {
      setManualStatus({ ok: false, text: `No entendí: ${invalid.join(', ')}` });
      return;
    }
    if (numbers.length === 0) {
      setManualStatus({ ok: false, text: 'Ingresá al menos un número (ej: 3, 15, 20-25)' });
      return;
    }
    if (manualName.trim().length < 2) {
      setManualStatus({ ok: false, text: 'Ingresá el nombre del comprador' });
      return;
    }
    setIsSavingManual(true);
    setManualStatus(null);
    try {
      const res = await fetch('/api/admin/orders/manual', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: manualName.trim(),
          contact: manualContact.trim(),
          numbers,
        }),
      });
      const json = await res.json();
      if (!json.ok) {
        setManualStatus({ ok: false, text: json.error ?? 'No se pudo registrar la venta' });
        return;
      }
      setManualStatus({
        ok: true,
        text: `Listo: ${numbers.join(', ')} marcados como pagados a nombre de ${manualName.trim()}.`,
      });
      setManualNumbers('');
      setManualName('');
      setManualContact('');
      load();
    } catch {
      setManualStatus({ ok: false, text: 'Error de conexión' });
    } finally {
      setIsSavingManual(false);
    }
  };

  const handleDownloadBackup = async () => {
    if (isDownloadingBackup) return;
    setIsDownloadingBackup(true);
    setBackupError(null);
    try {
      const res = await fetch('/api/admin/backup');
      if (!res.ok) {
        const json = await res.json().catch(() => null);
        setBackupError(json?.error ?? 'No se pudo descargar la copia de seguridad');
        return;
      }
      const disposition = res.headers.get('content-disposition') ?? '';
      const fileName = disposition.match(/filename="([^"]+)"/)?.[1] ?? 'rifa-backup.db';
      const url = URL.createObjectURL(await res.blob());
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      setBackupError('Error de conexión: no se pudo descargar la copia de seguridad');
    } finally {
      setIsDownloadingBackup(false);
    }
  };

  const handleConfirm = async (orderId: string) => {
    if (!confirm('¿Confirmás que recibiste el pago? Los números quedan vendidos.')) return;
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/confirm`, { method: 'POST' });
      const json = await res.json();
      setCancelError(json.ok ? null : (json.error ?? 'No se pudo confirmar el pago'));
    } catch {
      setCancelError('Error de conexión: no se pudo confirmar el pago');
    }
    load();
  };

  const handleCancel = async (orderId: string) => {
    if (!confirm('¿Cancelar esta orden y liberar sus números?')) return;
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/cancel`, { method: 'POST' });
      const json = await res.json();
      setCancelError(json.ok ? null : (json.error ?? 'No se pudo cancelar la orden'));
    } catch {
      setCancelError('Error de conexión: no se pudo cancelar la orden');
    }
    load();
  };

  return (
    <div className="flex-1 bg-gradient-to-b from-violet-50 to-white">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-slate-800">{raffleName} — Administración</h1>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={handleDownloadBackup}
              disabled={isDownloadingBackup}
              className="text-sm font-medium text-violet-600 hover:text-violet-800 disabled:opacity-50"
            >
              {isDownloadingBackup ? 'Preparando copia…' : '⬇ Descargar copia de seguridad'}
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="text-sm font-medium text-slate-500 hover:text-slate-700"
            >
              Salir
            </button>
          </div>
        </div>

        {isWelcome && (
          <section className="mt-6 rounded-3xl bg-gradient-to-r from-violet-100 to-pink-100 p-6">
            <h2 className="text-xl font-extrabold text-slate-800">🎉 ¡Tu rifa está publicada!</h2>
            <p className="mt-1 text-slate-700">
              Ya se pueden comprar números. Compartí el link de abajo para que la gente
              participe 👇
            </p>
          </section>
        )}

        <div className="mt-6">
          <SalesSection
            isPublished={Boolean(settings?.publishedAt)}
            raffleName={raffleName}
            shareUrl={shareUrl}
            description={settings?.raffleDescription ?? null}
            isDonationEnabled={isDonationEnabled}
          />
        </div>

        {backupError && (
          <p className="mt-4 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-600">{backupError}</p>
        )}

        {error && <p className="mt-4 text-sm text-rose-600">{error}</p>}

        {data && (
          <>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
              {[
                ['Vendidos', `${data.stats.sold} / ${data.stats.totalNumbers}`],
                ['Reservados', String(data.stats.reserved)],
                ['Disponibles', String(data.stats.available)],
                ['Recaudado', formatArs(data.stats.revenueCents)],
                ...(data.stats.donationsCents > 0
                  ? [['De eso, en donaciones', formatArs(data.stats.donationsCents)]]
                  : []),
                ...(data.stats.conflictCents > 0
                  ? [['⚠ Cobrado en conflicto', formatArs(data.stats.conflictCents)]]
                  : []),
              ].map(([label, value]) => (
                <div
                  key={label}
                  className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-violet-100"
                >
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
                    {label}
                  </p>
                  <p className="mt-1 text-2xl font-extrabold text-slate-800">{value}</p>
                </div>
              ))}
            </div>

            <div className="mt-6 rounded-2xl bg-white p-5 shadow-sm ring-1 ring-violet-100">
              <h2 className="text-sm font-bold uppercase tracking-wide text-violet-600">
                Registrar venta manual
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Para ventas en efectivo o transferencia: los números quedan marcados como
                vendidos en la página.
              </p>
              <div className="mt-3 grid gap-3 sm:grid-cols-[1fr_1fr_1fr_auto]">
                <input
                  type="text"
                  value={manualNumbers}
                  onChange={(e) => setManualNumbers(e.target.value)}
                  placeholder="Números (ej: 3, 15, 20-25)"
                  aria-label="Números vendidos"
                  className="w-full rounded-xl border border-violet-100 px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-violet-300"
                />
                <input
                  type="text"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="Nombre del comprador *"
                  aria-label="Nombre del comprador"
                  className="w-full rounded-xl border border-violet-100 px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-violet-300"
                />
                <input
                  type="text"
                  value={manualContact}
                  onChange={(e) => setManualContact(e.target.value)}
                  placeholder="Contacto (opcional)"
                  aria-label="Contacto del comprador"
                  className="w-full rounded-xl border border-violet-100 px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-violet-300"
                />
                <button
                  type="button"
                  onClick={handleManualSale}
                  disabled={isSavingManual}
                  className="rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 px-5 py-2.5 text-sm font-bold text-white transition enabled:hover:opacity-90 disabled:opacity-40"
                >
                  {isSavingManual ? 'Guardando…' : 'Marcar pagados'}
                </button>
              </div>
              {manualStatus && (
                <p
                  className={`mt-2 rounded-lg px-3 py-2 text-sm ${
                    manualStatus.ok
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-rose-50 text-rose-600'
                  }`}
                >
                  {manualStatus.text}
                </p>
              )}
            </div>

            {cancelError && (
              <p className="mt-6 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-600">
                {cancelError}
              </p>
            )}

            <div className="mt-6 overflow-x-auto rounded-2xl bg-white shadow-sm ring-1 ring-violet-100">
              <table className="w-full min-w-[720px] text-left text-sm">
                <thead className="border-b border-violet-50 text-xs uppercase tracking-wide text-slate-400">
                  <tr>
                    <th className="px-4 py-3">Números</th>
                    <th className="px-4 py-3">Comprador</th>
                    <th className="px-4 py-3">Contacto</th>
                    <th className="px-4 py-3">Monto</th>
                    <th className="px-4 py-3">Estado</th>
                    <th className="px-4 py-3">Creada</th>
                    <th className="px-4 py-3" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-violet-50">
                  {data.orders.map((order) => {
                    const isManual = order.mpPaymentId === MANUAL_PAYMENT_ID;
                    const isAwaitingTransfer = order.status === 'pending' && order.paymentKind === 'transfer';
                    const badge =
                      order.status === 'paid' && isManual
                        ? { label: 'Pagada (manual)', className: 'bg-sky-100 text-sky-700' }
                        : isAwaitingTransfer
                          ? { label: 'Esperando comprobante', className: 'bg-amber-100 text-amber-800' }
                          : STATUS_BADGES[order.status];
                    return (
                      <tr key={order.id} className="text-slate-700">
                        <td className="px-4 py-3 font-semibold">
                          {order.kind === 'donation' ? '💝 Donación' : order.numbers.join(', ')}
                        </td>
                        <td className="px-4 py-3">{order.buyerName}</td>
                        <td className="px-4 py-3 text-slate-500">{order.buyerContact}</td>
                        <td className="px-4 py-3">{formatArs(order.totalAmountCents)}</td>
                        <td className="px-4 py-3">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-bold ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-slate-500">
                          {new Date(order.createdAt).toLocaleString('es-AR', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </td>
                        <td className="space-x-3 whitespace-nowrap px-4 py-3">
                          {isAwaitingTransfer && (
                            <button
                              type="button"
                              onClick={() => handleConfirm(order.id)}
                              className="text-xs font-semibold text-emerald-600 hover:text-emerald-800"
                            >
                              Confirmar pago
                            </button>
                          )}
                          {(order.status === 'pending' ||
                            order.status === 'conflict' ||
                            (order.status === 'paid' && isManual)) && (
                            <button
                              type="button"
                              onClick={() => handleCancel(order.id)}
                              className="text-xs font-semibold text-rose-500 hover:text-rose-700"
                            >
                              Cancelar
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                  {data.orders.length === 0 && (
                    <tr>
                      <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                        Todavía no hay órdenes.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        <div className="mt-10 grid gap-6 lg:grid-cols-2">
          <div className="space-y-6">
            <RaffleSettingsSection settings={settings} />
            <ImagesSection images={images} />
            <StorySection story={story} />
            <UpdatesSection updates={updates} images={images} />
            <DrawSection draw={draw} winner={winner} />
            <GoalSection goal={goal} />
            <PaymentMethodsSection methods={paymentMethods} transfer={transfer} />
          </div>
          <div className="space-y-6">
            <MercadoPagoSection status={mpStatus} outcome={mpOutcome} />
            {canChangePassword && <PasswordSection />}
          </div>
        </div>
      </div>
    </div>
  );
}
