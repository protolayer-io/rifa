'use client';

import { useState, type FormEvent } from 'react';
import { MIN_PASSWORD_LENGTH } from '@/lib/auth-rules';
import { ErrorMessage, Field, PRIMARY_BUTTON } from './fields';

interface AccountStepProps {
  hasAccount: boolean;
  onDone: () => void;
}

/** Paso 1: código de acceso del dueño y cuenta del organizador. */
export function AccountStep({ hasAccount, onDone }: AccountStepProps) {
  const [code, setCode] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [passwordConfirm, setPasswordConfirm] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);

  if (hasAccount) {
    return (
      <div className="space-y-4">
        <h2 className="text-xl font-bold text-slate-800">✅ Tu cuenta ya está creada</h2>
        <p className="text-slate-600">Seguí con los datos de la rifa.</p>
        <div className="flex justify-end">
          <button type="button" onClick={onDone} className={PRIMARY_BUTTON}>
            Siguiente
          </button>
        </div>
      </div>
    );
  }

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (isSending) return;
    if (password.length < MIN_PASSWORD_LENGTH) {
      setError(`La contraseña tiene que tener al menos ${MIN_PASSWORD_LENGTH} caracteres`);
      return;
    }
    if (password !== passwordConfirm) {
      setError('Las contraseñas no coinciden');
      return;
    }
    setIsSending(true);
    setError(null);
    try {
      const res = await fetch('/api/setup/account', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code, email, password, passwordConfirm }),
      });
      const json = await res.json();
      if (!json.ok) {
        setError(json.error ?? 'No se pudo crear la cuenta');
        return;
      }
      onDone();
    } catch {
      setError('Error de conexión. Revisá tu internet e intentá de nuevo.');
    } finally {
      setIsSending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <h2 className="text-xl font-bold text-slate-800">¡Hola! Empecemos 👋</h2>
        <p className="mt-1 text-slate-600">
          En 4 pasos vas a dejar tu rifa lista para recibir pagos. Primero, creá tu cuenta
          para entrar al panel.
        </p>
      </div>
      <Field
        label="Código de acceso"
        help="Te lo pasó quien te dio el link de este sitio."
        value={code}
        onChange={(e) => setCode(e.target.value)}
        autoComplete="off"
        required
      />
      <Field
        label="Tu email"
        type="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
        autoComplete="username"
        required
      />
      <Field
        label="Elegí una contraseña"
        type="password"
        help={`Al menos ${MIN_PASSWORD_LENGTH} caracteres. Usá una que no uses en otros sitios.`}
        value={password}
        onChange={(e) => setPassword(e.target.value)}
        autoComplete="new-password"
        required
      />
      <Field
        label="Repetí la contraseña"
        type="password"
        value={passwordConfirm}
        onChange={(e) => setPasswordConfirm(e.target.value)}
        autoComplete="new-password"
        required
      />
      {error && <ErrorMessage>{error}</ErrorMessage>}
      <div className="flex justify-end">
        <button type="submit" disabled={isSending} className={PRIMARY_BUTTON}>
          {isSending ? 'Creando tu cuenta…' : 'Crear cuenta y seguir'}
        </button>
      </div>
    </form>
  );
}
