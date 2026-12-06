'use client';

import type { RaffleSettings } from '@/lib/settings';
import { RaffleSettingsForm } from '../RaffleSettingsForm';

interface RaffleStepProps {
  settings: RaffleSettings | null;
  onBack: () => void;
  onDone: () => void;
}

/** Paso 2: datos de la rifa, con el número final calculado en vivo. */
export function RaffleStep({ settings, onBack, onDone }: RaffleStepProps) {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-slate-800">Datos de la rifa</h2>
        <p className="mt-1 text-slate-600">
          Podés cambiarlos más adelante desde tu panel, mientras no queden afuera números ya
          vendidos.
        </p>
      </div>
      <RaffleSettingsForm
        initial={settings}
        submitLabel="Guardar y seguir"
        onSaved={onDone}
        onBack={onBack}
      />
    </div>
  );
}
