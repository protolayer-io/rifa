'use client';

import type { RaffleSettings } from '@/lib/settings';
import type { RaffleImage } from '@/lib/images-types';
import { hasStory, type RaffleStory } from '@/lib/story-types';
import { ImagesManager } from '../ImagesManager';
import { StoryForm } from '../StoryForm';
import type { RaffleDraw } from '@/lib/draw-types';
import { DrawForm } from '../DrawForm';
import type { FundraisingGoal } from '@/lib/goal-types';
import { GoalForm } from '../GoalForm';
import { RaffleSettingsForm } from '../RaffleSettingsForm';

interface RaffleStepProps {
  settings: RaffleSettings | null;
  images: RaffleImage[];
  story: RaffleStory;
  draw: RaffleDraw;
  goal: FundraisingGoal;
  onBack: () => void;
  onDone: () => void;
}

/** Paso 2: datos de la rifa, con el número final calculado en vivo. */
export function RaffleStep({ settings, images, story, draw, goal, onBack, onDone }: RaffleStepProps) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-slate-800">Datos de la rifa</h2>
        <p className="mt-1 text-slate-600">
          Podés cambiarlos más adelante desde tu panel, mientras no queden afuera números ya
          vendidos.
        </p>
      </div>
      <details className="rounded-2xl border border-slate-200 p-4" open={images.length > 0}>
        <summary className="cursor-pointer font-medium text-slate-700">
          📷 Fotos de la causa (opcional)
        </summary>
        <div className="mt-3">
          <ImagesManager initial={images} />
        </div>
      </details>
      <details className="rounded-2xl border border-slate-200 p-4" open={hasStory(story)}>
        <summary className="cursor-pointer font-medium text-slate-700">📝 La historia (opcional)</summary>
        <div className="mt-3">
          <StoryForm initial={story} />
        </div>
      </details>
      <details className="rounded-2xl border border-slate-200 p-4" open={Boolean(draw.prize || draw.drawAt)}>
        <summary className="cursor-pointer font-medium text-slate-700">🎁 Premio y fecha del sorteo (opcional)</summary>
        <div className="mt-3">
          <DrawForm initial={draw} />
        </div>
      </details>
      <details className="rounded-2xl border border-slate-200 p-4" open={goal.goalCents !== null}>
        <summary className="cursor-pointer font-medium text-slate-700">🎯 Meta de recaudación (opcional)</summary>
        <div className="mt-3">
          <GoalForm initial={goal} />
        </div>
      </details>
      <RaffleSettingsForm
        initial={settings}
        submitLabel="Guardar y seguir"
        onSaved={onDone}
        onBack={onBack}
      />
    </div>
  );
}
