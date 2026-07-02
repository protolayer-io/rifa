/** Validación compartida entre el formulario (cliente) y la API (server). */

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PHONE_RE = /^\+?[\d\s()-]{6,20}$/;

export function isValidName(value: string): boolean {
  return value.trim().length >= 2 && value.trim().length <= 80;
}

export function isValidContact(value: string): boolean {
  const v = value.trim();
  return v.length >= 5 && v.length <= 120 && (EMAIL_RE.test(v) || PHONE_RE.test(v));
}
