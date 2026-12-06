'use client';

import type { RaffleImage } from '@/lib/images-types';
import { ImagesManager } from '../ImagesManager';
import { Card } from './Card';

export function ImagesSection({ images }: { images: RaffleImage[] }) {
  return (
    <Card title="Fotos de la causa">
      <ImagesManager initial={images} />
    </Card>
  );
}
