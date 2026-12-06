'use client';

import type { RaffleDraw } from '@/lib/draw-types';
import { DrawForm, WinnerForm } from '../DrawForm';
import { Card } from './Card';

interface DrawSectionProps {
  draw: RaffleDraw;
  winner: { number: number; buyerName: string; buyerContact: string } | null;
}

export function DrawSection({ draw, winner }: DrawSectionProps) {
  return (
    <Card title="Premio y sorteo">
      <DrawForm initial={draw} />
      <hr className="my-5 border-slate-100" />
      <WinnerForm initial={winner} />
    </Card>
  );
}
