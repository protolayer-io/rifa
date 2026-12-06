'use client';

import { useState, type FormEvent } from 'react';
import type { RaffleImage } from '@/lib/images-types';
import { UPDATE_MAX_LENGTH, type RaffleUpdate } from '@/lib/updates-types';
import { Card } from './Card';

const INPUT = 'mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-200';

async function send(url: string, method: string, body?: object) {
  try {
    const res = await fetch(url, {
      method,
      headers: body ? { 'Content-Type': 'application/json' } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    });
    return (await res.json()) as { ok: boolean; data?: unknown; error?: string };
  } catch {
    return { ok: false, error: 'Error de conexión. Revisá tu internet e intentá de nuevo.' };
  }
}

/** Panel: publicar, editar y borrar novedades de la causa. */
export function UpdatesSection({ updates: initial, images }: { updates: RaffleUpdate[]; images: RaffleImage[] }) {
  const [updates, setUpdates] = useState(initial);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [imageId, setImageId] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const reset = () => {
    setEditingId(null);
    setBody('');
    setImageId('');
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const payload = { body, imageId: imageId || null };
    const json = editingId ? await send(`/api/admin/updates/${editingId}`, 'PUT', payload) : await send('/api/admin/updates', 'POST', payload);
    if (!json.ok) return setMessage({ ok: false, text: json.error ?? 'No se pudo guardar' });
    const saved = json.data as RaffleUpdate;
    setUpdates((list) => (editingId ? list.map((u) => (u.id === saved.id ? saved : u)) : [saved, ...list]));
    setMessage({ ok: true, text: editingId ? '✅ Novedad editada.' : '✅ Novedad publicada. Ya se ve en la página.' });
    reset();
  };

  const remove = async (id: string) => {
    if (!confirm('¿Borrar esta novedad?')) return;
    const json = await send(`/api/admin/updates/${id}`, 'DELETE');
    if (!json.ok) return setMessage({ ok: false, text: json.error ?? 'No se pudo borrar' });
    setUpdates((list) => list.filter((u) => u.id !== id));
    if (editingId === id) reset();
  };

  return (
    <Card title="Novedades">
      <form onSubmit={submit} className="space-y-3 text-sm text-slate-700">
        <p className="text-slate-500">Contá cómo sigue la situación: da motivos para volver a entrar y compartir.</p>
        <label className="block">
          <span className="font-medium">{editingId ? 'Editar la novedad' : 'Publicar una novedad'}</span>
          <textarea value={body} onChange={(e) => setBody(e.target.value)} maxLength={UPDATE_MAX_LENGTH} rows={4} className={INPUT} placeholder="Hoy Ana salió de terapia intensiva…" />
        </label>
        {images.length > 0 && (
          <label className="block">
            <span className="font-medium">Foto (opcional)</span>
            <select value={imageId} onChange={(e) => setImageId(e.target.value)} className={INPUT}>
              <option value="">Sin foto</option>
              {images.map((image, index) => (
                <option key={image.id} value={image.id}>
                  Foto {index + 1}
                  {image.alt ? ` — ${image.alt}` : ''}
                </option>
              ))}
            </select>
          </label>
        )}
        {message && (
          <p role="status" className={`rounded-lg px-3 py-2 ${message.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'}`}>
            {message.text}
          </p>
        )}
        <div className="flex gap-2">
          <button type="submit" className="rounded-xl bg-violet-600 px-4 py-2 font-semibold text-white hover:bg-violet-700">
            {editingId ? 'Guardar cambios' : 'Publicar novedad'}
          </button>
          {editingId && (
            <button type="button" onClick={reset} className="rounded-xl px-4 py-2 font-medium text-slate-600 hover:bg-slate-100">
              Cancelar
            </button>
          )}
        </div>
      </form>
      {updates.length > 0 && (
        <ul className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-sm">
          {updates.map((update) => (
            <li key={update.id} className="flex items-start justify-between gap-3">
              <p className="line-clamp-2 text-slate-600">
                <span className="font-medium text-slate-400">{new Date(update.createdAt).toLocaleDateString('es-AR')}</span> {update.body}
              </p>
              <div className="flex shrink-0 gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditingId(update.id);
                    setBody(update.body);
                    setImageId(update.image?.id ?? '');
                  }}
                  className="rounded-lg px-2 py-1 font-medium text-violet-700 hover:bg-violet-50"
                >
                  Editar
                </button>
                <button type="button" onClick={() => remove(update.id)} className="rounded-lg px-2 py-1 font-medium text-rose-600 hover:bg-rose-50">
                  Borrar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
