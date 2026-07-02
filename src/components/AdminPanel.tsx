'use client';

import { useCallback, useEffect, useState } from 'react';
import { formatArs } from '@/lib/money';
import type { Order, OrderStatus } from '@/lib/orders';

interface AdminStats {
  totalNumbers: number;
  sold: number;
  reserved: number;
  available: number;
  revenueCents: number;
}

interface AdminData {
  stats: AdminStats;
  orders: Order[];
}

const REFRESH_MS = 10_000;

const STATUS_BADGES: Record<OrderStatus, { label: string; className: string }> = {
  paid: { label: 'Pagada', className: 'bg-emerald-100 text-emerald-700' },
  pending: { label: 'Pendiente', className: 'bg-amber-100 text-amber-700' },
  expired: { label: 'Expirada', className: 'bg-slate-100 text-slate-500' },
  cancelled: { label: 'Cancelada', className: 'bg-slate-100 text-slate-500' },
  conflict: { label: '⚠ Conflicto', className: 'bg-rose-100 text-rose-700' },
};

export function AdminPanel({ raffleName = 'Rifa Vero' }: { raffleName?: string }) {
  const [key, setKey] = useState('');
  const [savedKey, setSavedKey] = useState<string | null>(null);
  const [data, setData] = useState<AdminData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSavedKey(sessionStorage.getItem('rifa-admin-key'));
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const load = useCallback(async (adminKey: string) => {
    try {
      const res = await fetch('/api/admin/orders', {
        headers: { Authorization: `Bearer ${adminKey}` },
      });
      const json = await res.json();
      if (!json.ok) {
        setError(res.status === 401 ? 'Clave incorrecta' : json.error);
        if (res.status === 401) {
          sessionStorage.removeItem('rifa-admin-key');
          setSavedKey(null);
          setData(null);
        }
        return;
      }
      setError(null);
      setData(json.data);
    } catch {
      setError('Error de conexión');
    }
  }, []);

  useEffect(() => {
    if (!savedKey) return;
    const initial = setTimeout(() => load(savedKey), 0);
    const timer = setInterval(() => load(savedKey), REFRESH_MS);
    return () => {
      clearTimeout(initial);
      clearInterval(timer);
    };
  }, [savedKey, load]);

  const handleLogin = () => {
    if (!key.trim()) return;
    sessionStorage.setItem('rifa-admin-key', key.trim());
    setSavedKey(key.trim());
    setKey('');
  };

  const handleCancel = async (orderId: string) => {
    if (!savedKey) return;
    if (!confirm('¿Cancelar esta orden y liberar sus números?')) return;
    await fetch(`/api/admin/orders/${orderId}/cancel`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${savedKey}` },
    });
    load(savedKey);
  };

  if (!savedKey) {
    return (
      <div className="flex flex-1 items-center justify-center bg-gradient-to-b from-violet-50 to-white p-4">
        <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-lg ring-1 ring-violet-100">
          <h1 className="text-xl font-bold text-slate-800">Administración</h1>
          <p className="mt-1 text-sm text-slate-500">Ingresá la clave de administración.</p>
          <input
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleLogin()}
            placeholder="Clave"
            className="mt-4 w-full rounded-xl border border-violet-100 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-violet-300"
          />
          {error && <p className="mt-2 text-sm text-rose-600">{error}</p>}
          <button
            type="button"
            onClick={handleLogin}
            className="mt-4 w-full rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 px-4 py-3 text-sm font-bold text-white transition hover:opacity-90"
          >
            Entrar
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 bg-gradient-to-b from-violet-50 to-white">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-slate-800">{raffleName} — Administración</h1>
          <button
            type="button"
            onClick={() => {
              sessionStorage.removeItem('rifa-admin-key');
              setSavedKey(null);
              setData(null);
            }}
            className="text-sm font-medium text-slate-500 hover:text-slate-700"
          >
            Salir
          </button>
        </div>

        {error && <p className="mt-4 text-sm text-rose-600">{error}</p>}

        {data && (
          <>
            <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ['Vendidos', `${data.stats.sold} / ${data.stats.totalNumbers}`],
                ['Reservados', String(data.stats.reserved)],
                ['Disponibles', String(data.stats.available)],
                ['Recaudado', formatArs(data.stats.revenueCents)],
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
                    const badge = STATUS_BADGES[order.status];
                    return (
                      <tr key={order.id} className="text-slate-700">
                        <td className="px-4 py-3 font-semibold">{order.numbers.join(', ')}</td>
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
                        <td className="px-4 py-3">
                          {(order.status === 'pending' || order.status === 'conflict') && (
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
      </div>
    </div>
  );
}
