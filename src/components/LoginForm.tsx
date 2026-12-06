'use client';

import { useState, type FormEvent } from 'react';

const INPUT_CLASS =
  'mt-1 w-full rounded-xl border border-violet-100 px-4 py-3 text-sm outline-none focus:ring-2 focus:ring-violet-300';

/** Ingreso al panel: email y contraseña, o la clave de emergencia del dueño. */
export function LoginForm({
  raffleName,
  showSetupLink = false,
}: {
  raffleName: string;
  showSetupLink?: boolean;
}) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adminKey, setAdminKey] = useState('');
  const [useKey, setUseKey] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSending) return;
    setIsSending(true);
    setError(null);
    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(useKey ? { adminKey } : { email, password }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? 'No se pudo ingresar');
        return;
      }
      window.location.assign('/admin');
    } catch {
      setError('Error de conexión. Revisá tu internet e intentá de nuevo.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <div className="flex flex-1 items-center justify-center bg-gradient-to-b from-violet-50 to-white p-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-lg ring-1 ring-violet-100"
      >
        <h1 className="text-xl font-bold text-slate-800">{raffleName}</h1>
        <p className="mt-1 text-sm text-slate-500">Ingresá a tu panel de administración.</p>
        {showSetupLink && (
          <a
            href="/configurar"
            className="mt-4 block rounded-xl bg-violet-50 px-4 py-3 text-sm font-semibold text-violet-700 hover:bg-violet-100"
          >
            ¿Primera vez? Configurá tu rifa →
          </a>
        )}

        {useKey ? (
          <label className="mt-4 block text-sm font-medium text-slate-700">
            Clave de administración
            <input
              type="password"
              value={adminKey}
              onChange={(e) => setAdminKey(e.target.value)}
              autoComplete="off"
              required
              className={INPUT_CLASS}
            />
          </label>
        ) : (
          <>
            <label className="mt-4 block text-sm font-medium text-slate-700">
              Email
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="username"
                required
                className={INPUT_CLASS}
              />
            </label>
            <label className="mt-3 block text-sm font-medium text-slate-700">
              Contraseña
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                required
                className={INPUT_CLASS}
              />
            </label>
          </>
        )}

        {error && (
          <p role="alert" className="mt-3 text-sm text-rose-600">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={isSending}
          className="mt-5 w-full rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 px-4 py-3 text-sm font-bold text-white transition hover:opacity-90 disabled:opacity-50"
        >
          {isSending ? 'Ingresando…' : 'Entrar'}
        </button>

        <button
          type="button"
          onClick={() => {
            setUseKey(!useKey);
            setError(null);
          }}
          className="mt-4 w-full text-center text-xs text-slate-400 hover:text-slate-600"
        >
          {useKey ? 'Entrar con email y contraseña' : 'Soy el dueño del sitio: entrar con la clave'}
        </button>
      </form>
    </div>
  );
}
