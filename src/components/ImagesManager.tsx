'use client';

import Image from 'next/image';
import { useState, type ChangeEvent } from 'react';
import type { RaffleImage } from '@/lib/images-types';

const MAX_IMAGES = 4;

interface ImagesManagerProps {
  initial: RaffleImage[];
}

async function send(url: string, init: RequestInit): Promise<{ ok: boolean; data?: unknown; error?: string }> {
  try {
    const res = await fetch(url, init);
    return await res.json();
  } catch {
    return { ok: false, error: 'Error de conexión. Revisá tu internet e intentá de nuevo.' };
  }
}

const jsonInit = (method: string, body: object): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

/** Subir, ordenar, describir y borrar las fotos de la causa (asistente y panel). */
export function ImagesManager({ initial }: ImagesManagerProps) {
  const [images, setImages] = useState<RaffleImage[]>(initial);
  const [error, setError] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setIsUploading(true);
    setError(null);
    const form = new FormData();
    form.set('file', file);
    const json = await send('/api/admin/images', { method: 'POST', body: form });
    setIsUploading(false);
    if (!json.ok) return setError(json.error ?? 'No se pudo subir la foto');
    setImages((current) => [...current, json.data as RaffleImage]);
  };

  const remove = async (id: string) => {
    if (!confirm('¿Borrar esta foto?')) return;
    const json = await send(`/api/admin/images/${id}`, { method: 'DELETE' });
    if (!json.ok) return setError(json.error ?? 'No se pudo borrar');
    setImages((current) => current.filter((image) => image.id !== id));
  };

  const move = async (index: number, delta: -1 | 1) => {
    const next = [...images];
    const [moved] = next.splice(index, 1);
    next.splice(index + delta, 0, moved);
    const json = await send('/api/admin/images/order', jsonInit('PUT', { ids: next.map((i) => i.id) }));
    if (!json.ok) return setError(json.error ?? 'No se pudo reordenar');
    setImages(next);
  };

  const saveAlt = async (id: string, alt: string) => {
    const json = await send(`/api/admin/images/${id}`, jsonInit('PATCH', { alt }));
    if (!json.ok) setError(json.error ?? 'No se pudo guardar la descripción');
  };

  return (
    <div className="space-y-3 text-sm">
      <p className="text-slate-600">
        Hasta {MAX_IMAGES} fotos (JPG, PNG o WebP, de 8 MB como máximo). La primera es la principal y
        se usa al compartir el link.
      </p>
      <p className="rounded-lg bg-amber-50 px-3 py-2 text-amber-900">
        Elegí fotos que la persona esté de acuerdo en mostrar. Evitá fotos de heridas o de documentos.
        Al subirlas se borra la ubicación y otros datos ocultos de la foto.
      </p>

      {images.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2">
          {images.map((image, index) => (
            <li key={image.id} className="rounded-xl bg-white p-2 ring-1 ring-violet-100">
              <Image
                src={`/api/images/${image.id}`}
                alt={image.alt || `Foto ${index + 1}`}
                width={image.width}
                height={image.height}
                unoptimized
                className="h-36 w-full rounded-lg object-cover"
              />
              {index === 0 && <p className="mt-1 text-xs font-semibold text-violet-700">⭐ Principal</p>}
              <label className="mt-2 block">
                <span className="text-xs text-slate-500">Descripción (para quien no ve la foto)</span>
                <input
                  defaultValue={image.alt}
                  maxLength={200}
                  onBlur={(e) => saveAlt(image.id, e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1"
                />
              </label>
              <div className="mt-2 flex gap-1">
                <button type="button" onClick={() => move(index, -1)} disabled={index === 0} aria-label="Mover antes" className="rounded-lg px-2 py-1 ring-1 ring-slate-200 disabled:opacity-30">
                  ↑
                </button>
                <button type="button" onClick={() => move(index, 1)} disabled={index === images.length - 1} aria-label="Mover después" className="rounded-lg px-2 py-1 ring-1 ring-slate-200 disabled:opacity-30">
                  ↓
                </button>
                <button type="button" onClick={() => remove(image.id)} className="ml-auto rounded-lg px-2 py-1 font-medium text-rose-600 hover:bg-rose-50">
                  Borrar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {images.length < MAX_IMAGES && (
        <label className="block cursor-pointer rounded-xl border-2 border-dashed border-violet-200 px-4 py-4 text-center font-semibold text-violet-700 hover:bg-violet-50">
          {isUploading ? 'Subiendo…' : '📷 Agregar una foto'}
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={upload}
            disabled={isUploading}
            className="sr-only"
            aria-label="Agregar una foto"
          />
        </label>
      )}
      {error && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-rose-700">
          {error}
        </p>
      )}
    </div>
  );
}
