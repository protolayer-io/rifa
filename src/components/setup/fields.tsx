import type { InputHTMLAttributes } from 'react';

export const INPUT_CLASS =
  'mt-1 w-full rounded-xl border border-violet-100 px-4 py-3 text-base outline-none focus:ring-2 focus:ring-violet-300 disabled:bg-slate-50';

interface FieldProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  help?: string;
}

/** Campo con etiqueta y ayuda en lenguaje simple. */
export function Field({ label, help, ...input }: FieldProps) {
  return (
    <label className="block text-sm font-medium text-slate-700">
      {label}
      <input {...input} className={INPUT_CLASS} />
      {help && <span className="mt-1 block text-xs font-normal text-slate-500">{help}</span>}
    </label>
  );
}

export function ErrorMessage({ children }: { children: React.ReactNode }) {
  return (
    <p role="alert" className="rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700">
      {children}
    </p>
  );
}

export const PRIMARY_BUTTON =
  'rounded-xl bg-gradient-to-r from-violet-600 to-pink-500 px-5 py-3 text-sm font-bold text-white shadow-lg shadow-violet-200 transition hover:opacity-90 disabled:opacity-50';
export const SECONDARY_BUTTON =
  'rounded-xl px-5 py-3 text-sm font-semibold text-slate-600 transition hover:bg-slate-100 disabled:opacity-50';
