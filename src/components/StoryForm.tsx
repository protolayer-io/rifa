'use client';

import { useState, type FormEvent } from 'react';
import { STORY_LIMITS, type RaffleStory } from '@/lib/story-types';

const INPUT = 'mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-200';

/** Editar "La historia" (asistente y panel). */
export function StoryForm({ initial }: { initial: RaffleStory }) {
  const [name, setName] = useState(initial.beneficiaryName ?? '');
  const [age, setAge] = useState(initial.beneficiaryAge?.toString() ?? '');
  const [location, setLocation] = useState(initial.beneficiaryLocation ?? '');
  const [story, setStory] = useState(initial.story ?? '');
  const [highlight, setHighlight] = useState(initial.highlight ?? '');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const ageNumber = age.trim() === '' ? null : Number(age);
    if (ageNumber !== null && !Number.isInteger(ageNumber)) {
      setMessage({ ok: false, text: 'La edad tiene que ser un número entero' });
      return;
    }
    setIsSaving(true);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/story', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          beneficiaryName: name,
          beneficiaryAge: ageNumber,
          beneficiaryLocation: location,
          story,
          highlight,
        }),
      });
      const json = await res.json();
      setMessage(json.ok ? { ok: true, text: '✅ Historia guardada. Ya se ve en la página.' } : { ok: false, text: json.error ?? 'No se pudo guardar' });
    } catch {
      setMessage({ ok: false, text: 'Error de conexión. Revisá tu internet e intentá de nuevo.' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3 text-sm text-slate-700">
      <p className="text-slate-500">
        Contá para quién es la ayuda y qué pasó. Todo es opcional: lo que dejes vacío no se muestra.
      </p>
      <div className="grid gap-3 sm:grid-cols-[1fr_6rem]">
        <label className="block">
          <span className="font-medium">Nombre de quien recibe la ayuda</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={STORY_LIMITS.name} className={INPUT} />
        </label>
        <label className="block">
          <span className="font-medium">Edad</span>
          <input value={age} onChange={(e) => setAge(e.target.value)} inputMode="numeric" className={INPUT} />
        </label>
      </div>
      <label className="block">
        <span className="font-medium">Ciudad o país</span>
        <input value={location} onChange={(e) => setLocation(e.target.value)} maxLength={STORY_LIMITS.location} className={INPUT} />
      </label>
      <div>
        <label className="block">
          <span className="font-medium">La historia</span>
          <textarea
            value={story}
            onChange={(e) => setStory(e.target.value)}
            maxLength={STORY_LIMITS.story}
            rows={8}
            aria-describedby="story-help"
            className={INPUT}
            placeholder={'Desde el 18 de octubre...\n\nNecesitamos cubrir:\n- Medicamentos\n- Estudios'}
          />
        </label>
        <p id="story-help" className="mt-1 text-xs text-slate-400">
          Dejá una línea en blanco entre párrafos. **Así** queda en negrita y con &quot;- &quot; al
          principio armás una lista. ({story.length}/{STORY_LIMITS.story})
        </p>
      </div>
      <label className="block">
        <span className="font-medium">Frase destacada</span>
        <input
          value={highlight}
          onChange={(e) => setHighlight(e.target.value)}
          maxLength={STORY_LIMITS.highlight}
          placeholder="Cada aporte puede hacer la diferencia"
          className={INPUT}
        />
      </label>
      {message && (
        <p role="status" className={`rounded-lg px-3 py-2 ${message.ok ? 'bg-emerald-50 text-emerald-800' : 'bg-rose-50 text-rose-700'}`}>
          {message.text}
        </p>
      )}
      <button type="submit" disabled={isSaving} className="rounded-xl bg-violet-600 px-4 py-2 font-semibold text-white hover:bg-violet-700 disabled:opacity-50">
        {isSaving ? 'Guardando…' : 'Guardar historia'}
      </button>
    </form>
  );
}
