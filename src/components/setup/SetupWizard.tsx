'use client';

import { useState } from 'react';
import type { MpOutcome, MpStatus } from '@/lib/mp-status';
import type { RaffleSettings } from '@/lib/settings';
import type { SetupProgress } from '@/lib/setup';
import type { SetupStep } from '@/lib/setup-steps';
import { AccountStep } from './AccountStep';
import { MercadoPagoStep } from './MercadoPagoStep';
import type { RaffleImage } from '@/lib/images-types';
import type { RaffleStory } from '@/lib/story-types';
import type { RaffleDraw } from '@/lib/draw-types';
import type { FundraisingGoal } from '@/lib/goal-types';
import { RaffleStep } from './RaffleStep';
import { ReviewStep } from './ReviewStep';
import { StepIndicator } from './StepIndicator';

interface SetupWizardProps {
  progress: SetupProgress;
  settings: RaffleSettings | null;
  mpStatus: MpStatus;
  mpOutcome: MpOutcome;
  images?: RaffleImage[];
  story: RaffleStory;
  draw: RaffleDraw;
  goal: FundraisingGoal;
}

/** Asistente de configuración: retoma en el primer paso sin completar. */
export function SetupWizard({ progress, settings, mpStatus, mpOutcome, images = [], story, draw, goal }: SetupWizardProps) {
  // Si vuelve de Mercado Pago con un error, se queda en el paso 3 para reintentar.
  const [step, setStep] = useState<SetupStep>(
    mpOutcome && mpOutcome !== 'conectado' && progress.hasSettings ? 3 : progress.step,
  );

  // Al terminar un paso se recarga para que el servidor recalcule el progreso.
  const reload = () => window.location.assign('/configurar');

  return (
    <main className="flex min-h-screen justify-center bg-gradient-to-b from-violet-50 to-white px-4 py-8 sm:py-14">
      <div className="w-full max-w-lg">
        <h1 className="mb-6 text-center text-2xl font-extrabold text-slate-800">
          Configurá tu rifa 🎟️
        </h1>
        <div className="space-y-6 rounded-3xl bg-white p-6 shadow-xl shadow-violet-100 ring-1 ring-violet-100 sm:p-8">
          <StepIndicator current={step} />
          {step === 1 && (
            <AccountStep
              hasAccount={progress.hasAccount}
              onDone={progress.hasAccount ? () => setStep(2) : reload}
            />
          )}
          {step === 2 && (
            <RaffleStep settings={settings} images={images} story={story} draw={draw} goal={goal} onBack={() => setStep(1)} onDone={reload} />
          )}
          {step === 3 && (
            <MercadoPagoStep
              status={mpStatus}
              outcome={mpOutcome}
              onBack={() => setStep(2)}
              onNext={() => setStep(4)}
            />
          )}
          {step === 4 && (
            <ReviewStep settings={settings} mpStatus={mpStatus} onBack={() => setStep(3)} />
          )}
        </div>
      </div>
    </main>
  );
}
