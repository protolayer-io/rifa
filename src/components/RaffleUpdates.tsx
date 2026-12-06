'use client';

import Image from 'next/image';
import { useState } from 'react';
import { updateAnchor, type RaffleUpdate } from '@/lib/updates-types';
import { RichText } from './RichText';

const VISIBLE = 3;

const formatDate = (iso: string) =>
  new Intl.DateTimeFormat('es-AR', { dateStyle: 'long', timeZone: 'America/Argentina/Buenos_Aires' }).format(new Date(iso));

function shareLink(shareUrl: string | null, id: string): string {
  const base = shareUrl ?? `${window.location.origin}${window.location.pathname}`;
  return `${base.replace(/\/$/, '')}/#${updateAnchor(id)}`;
}

function ShareUpdate({ update, raffleName, shareUrl }: { update: RaffleUpdate; raffleName: string; shareUrl: string | null }) {
  const [isCopied, setIsCopied] = useState(false);
  const whatsapp = () => {
    const text = `Novedades de ${raffleName}: ${update.body.slice(0, 140)}${update.body.length > 140 ? '…' : ''}\n${shareLink(shareUrl, update.id)}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shareLink(shareUrl, update.id));
      setIsCopied(true);
      setTimeout(() => setIsCopied(false), 2000);
    } catch {
      // Sin permiso de portapapeles: queda el botón de WhatsApp.
    }
  };
  return (
    <div className="mt-3 flex gap-2 text-xs font-semibold">
      <button type="button" onClick={whatsapp} className="rounded-lg px-2 py-1 text-emerald-700 ring-1 ring-emerald-200 hover:bg-emerald-50">
        Compartir por WhatsApp
      </button>
      <button type="button" onClick={copy} className="rounded-lg px-2 py-1 text-violet-700 ring-1 ring-violet-200 hover:bg-violet-50">
        {isCopied ? '¡Copiado!' : 'Copiar link'}
      </button>
    </div>
  );
}

/** "Novedades": de la más nueva a la más vieja, las últimas 3 y "Ver más". */
export function RaffleUpdates({ updates, raffleName, shareUrl }: { updates: RaffleUpdate[]; raffleName: string; shareUrl: string | null }) {
  const [isExpanded, setIsExpanded] = useState(false);
  if (updates.length === 0) return null;
  const visible = isExpanded ? updates : updates.slice(0, VISIBLE);
  return (
    <section aria-labelledby="novedades" className="mx-auto mt-8 max-w-2xl">
      <h2 id="novedades" className="text-center text-2xl font-bold text-slate-800">
        Novedades
      </h2>
      <ol className="mt-4 space-y-4">
        {visible.map((update) => (
          <li key={update.id} id={updateAnchor(update.id)} className="scroll-mt-6 rounded-3xl bg-white/90 p-5 text-slate-700 shadow-sm ring-1 ring-violet-100">
            <p className="text-sm font-semibold text-violet-700">
              <time dateTime={update.createdAt}>{formatDate(update.createdAt)}</time>
            </p>
            {update.image && (
              <Image
                src={`/api/images/${update.image.id}`}
                alt={update.image.alt}
                width={update.image.width}
                height={update.image.height}
                unoptimized
                className="mt-3 max-h-80 w-full rounded-2xl object-cover"
              />
            )}
            <RichText source={update.body} className="mt-3 leading-relaxed" />
            <ShareUpdate update={update} raffleName={raffleName} shareUrl={shareUrl} />
          </li>
        ))}
      </ol>
      {updates.length > VISIBLE && (
        <div className="mt-3 text-center">
          <button type="button" onClick={() => setIsExpanded((v) => !v)} className="font-semibold text-violet-700 hover:underline">
            {isExpanded ? 'Ver menos' : `Ver más (${updates.length - VISIBLE})`}
          </button>
        </div>
      )}
    </section>
  );
}
