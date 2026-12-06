'use client';

import Image from 'next/image';
import { useState } from 'react';
import type { RaffleImage } from '@/lib/images-types';

/** Fotos de la causa en la página pública: la principal grande y miniaturas. */
export function RaffleGallery({ images, raffleName }: { images: RaffleImage[]; raffleName: string }) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  if (images.length === 0) return null;
  const selected = images[Math.min(selectedIndex, images.length - 1)];
  const altFor = (image: RaffleImage, index: number) => image.alt || `${raffleName} — foto ${index + 1}`;

  return (
    <section aria-label="Fotos" className="mx-auto mt-6 max-w-2xl">
      <Image
        src={`/api/images/${selected.id}`}
        alt={altFor(selected, images.indexOf(selected))}
        width={selected.width}
        height={selected.height}
        unoptimized
        priority
        className="max-h-[28rem] w-full rounded-3xl object-cover shadow-lg ring-1 ring-violet-100"
      />
      {images.length > 1 && (
        <div className="mt-3 flex justify-center gap-2">
          {images.map((image, index) => (
            <button
              key={image.id}
              type="button"
              onClick={() => setSelectedIndex(index)}
              aria-label={`Ver foto ${index + 1}`}
              aria-pressed={image.id === selected.id}
              className={`overflow-hidden rounded-xl ring-2 ${
                image.id === selected.id ? 'ring-violet-500' : 'ring-transparent opacity-70 hover:opacity-100'
              }`}
            >
              <Image
                src={`/api/images/${image.id}`}
                alt=""
                width={image.width}
                height={image.height}
                unoptimized
                className="h-16 w-20 object-cover"
              />
            </button>
          ))}
        </div>
      )}
    </section>
  );
}
