'use client';

import { useState } from 'react';
import type { RaffleSettings } from '@/lib/settings';
import { RaffleSettingsForm } from '../RaffleSettingsForm';
import { Card, Notice } from './Card';

/** Editar los datos de la rifa (mismo formulario que el asistente). */
export function RaffleSettingsSection({ settings }: { settings: RaffleSettings | null }) {
  const [saved, setSaved] = useState(false);
  return (
    <Card title="Configuración de la rifa">
      <p className="mb-4 text-sm text-slate-500">
        Cambiar el precio no afecta las compras ya hechas. No se puede achicar el rango si dejaría
        afuera números vendidos o reservados.
      </p>
      {saved && (
        <div className="mb-4">
          <Notice tone="ok">✅ Cambios guardados. Ya se ven en la página.</Notice>
        </div>
      )}
      <RaffleSettingsForm
        initial={settings}
        submitLabel="Guardar cambios"
        onSaved={() => setSaved(true)}
      />
    </Card>
  );
}
