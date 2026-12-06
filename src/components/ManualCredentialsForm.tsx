'use client';

import { useState, type FormEvent } from 'react';

const DEVELOPERS_URL = 'https://www.mercadopago.com.ar/developers/panel/app';

/**
 * Conectar Mercado Pago pegando el Access Token propio, con los pasos para
 * sacarlo. Se usa en el asistente y en el panel.
 */
export function ManualCredentialsForm({ submitLabel = 'Guardar y verificar' }: { submitLabel?: string }) {
  const [accessToken, setAccessToken] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setError(null);
    try {
      const res = await fetch('/api/mercadopago/credentials', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ accessToken }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? 'No se pudo guardar la credencial');
        return;
      }
      // Igual que la vuelta del botón OAuth: el asistente sigue al paso 4 y el panel avisa.
      window.location.assign(`${window.location.pathname}?mp=conectado`);
    } catch {
      setError('Error de conexión. Revisá tu internet e intentá de nuevo.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-3 text-sm text-slate-700">
      <ol className="list-decimal space-y-2 pl-5">
        <li>
          Entrá a{' '}
          <a href={DEVELOPERS_URL} target="_blank" rel="noreferrer" className="font-medium text-sky-600 underline">
            Mercado Pago Developers
          </a>{' '}
          e iniciá sesión con la cuenta donde querés <strong>recibir la plata</strong>.
        </li>
        <li>
          Tocá <strong>Crear aplicación</strong> y elegí <strong>Checkout Pro</strong>. En{' '}
          <strong>Otros datos</strong> dejá el tipo de API <strong>API de Orders</strong>, poné un
          nombre (por ejemplo &quot;Rifa&quot;), aceptá los términos y tocá{' '}
          <strong>Crear aplicación</strong>.
        </li>
        <li>
          Arriba, tocá <strong>Producción</strong>. ⚠️ No uses las credenciales de{' '}
          <strong>Prueba</strong>: también empiezan con <code>APP_USR-</code>, pero con ellas no
          entra plata de verdad.
        </li>
        <li>
          La primera vez te pide <strong>activar el ambiente de producción</strong>: elegí tu
          sector, poné como sitio web el link de tu rifa, aceptá los términos y tocá{' '}
          <strong>Activar</strong>.
        </li>
        <li>
          En <strong>Credenciales de producción</strong>, copiá el <strong>Access Token</strong>{' '}
          (con el botón de copiar) y pegalo acá.
        </li>
      </ol>
      <p className="rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
        💡 Mercado Pago te va a mostrar tareas como &quot;Creá y configurá una order de pago&quot;,
        &quot;Configurar las notificaciones de pago&quot; o &quot;Salir a producción&quot;.{' '}
        <strong>Ignoralas:</strong> son para programadores y la rifa ya hace todo eso sola. Solo
        necesitás el Access Token.
      </p>
      <label className="block">
        <span className="font-medium text-slate-800">Access Token</span>
        <input
          type="password"
          value={accessToken}
          onChange={(e) => setAccessToken(e.target.value)}
          placeholder="APP_USR-..."
          autoComplete="off"
          spellCheck={false}
          required
          className="mt-1 w-full rounded-xl border border-slate-200 px-4 py-3 font-mono text-sm outline-none focus:border-violet-400 focus:ring-2 focus:ring-violet-200"
        />
      </label>
      <p className="text-xs text-slate-500">
        🔒 Es una clave privada: no se la pases a nadie. Acá se guarda cifrada y solo se usa para
        crear los cobros de tu rifa. Si algún día querés anularla, renovála desde Mercado Pago.
      </p>
      {error && (
        <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-rose-700">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={isSaving || !accessToken.trim()}
        className="w-full rounded-xl bg-sky-500 px-5 py-3 font-bold text-white transition hover:bg-sky-600 disabled:opacity-50"
      >
        {isSaving ? 'Verificando con Mercado Pago…' : submitLabel}
      </button>
    </form>
  );
}
