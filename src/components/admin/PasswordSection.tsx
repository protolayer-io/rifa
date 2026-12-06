'use client';

import { useState, type FormEvent } from 'react';
import { MIN_PASSWORD_LENGTH } from '@/lib/auth-rules';
import { Field, PRIMARY_BUTTON } from '../setup/fields';
import { Card, Notice } from './Card';

/** Cambiar la contraseña del organizador. */
export function PasswordSection() {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newPasswordConfirm, setNewPasswordConfirm] = useState('');
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setIsSaving(true);
    setMessage(null);
    try {
      const res = await fetch('/api/admin/password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword, newPasswordConfirm }),
      });
      const json = await res.json();
      if (!json.ok) {
        setMessage({ ok: false, text: json.error ?? 'No se pudo cambiar la contraseña' });
        return;
      }
      setMessage({ ok: true, text: 'Contraseña cambiada. Se cerraron las sesiones en otros dispositivos.' });
      setCurrentPassword('');
      setNewPassword('');
      setNewPasswordConfirm('');
    } catch {
      setMessage({ ok: false, text: 'Error de conexión. Revisá tu internet e intentá de nuevo.' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card title="Cambiar contraseña">
      <form onSubmit={submit} className="space-y-3">
        <Field
          label="Contraseña actual"
          type="password"
          value={currentPassword}
          onChange={(e) => setCurrentPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
        <Field
          label="Contraseña nueva"
          type="password"
          help={`Al menos ${MIN_PASSWORD_LENGTH} caracteres.`}
          value={newPassword}
          onChange={(e) => setNewPassword(e.target.value)}
          autoComplete="new-password"
          required
        />
        <Field
          label="Repetí la contraseña nueva"
          type="password"
          value={newPasswordConfirm}
          onChange={(e) => setNewPasswordConfirm(e.target.value)}
          autoComplete="new-password"
          required
        />
        {message && <Notice tone={message.ok ? 'ok' : 'error'}>{message.text}</Notice>}
        <button type="submit" disabled={isSaving} className={PRIMARY_BUTTON}>
          {isSaving ? 'Guardando…' : 'Cambiar contraseña'}
        </button>
      </form>
    </Card>
  );
}
