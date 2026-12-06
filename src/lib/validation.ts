/** Validación compartida entre el formulario (cliente) y la API (server). */

export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PHONE_RE = /^\+?[\d\s()-]{6,20}$/;
const MIN_PHONE_DIGITS = 6;

export function isValidName(value: string): boolean {
  return value.trim().length >= 2 && value.trim().length <= 80;
}

/**
 * Clave comparable de un contacto: email en minúscula o teléfono solo con
 * dígitos, así "+54 9 11 1234-5678" y "5491112345678" son el mismo comprador.
 */
export function normalizeContact(value: string): string {
  const v = value.trim().toLowerCase();
  return EMAIL_RE.test(v) ? v : v.replace(/\D/g, '');
}

export function isValidContact(value: string): boolean {
  const v = value.trim();
  if (v.length < 5 || v.length > 120) return false;
  if (EMAIL_RE.test(v)) return true;
  return PHONE_RE.test(v) && v.replace(/\D/g, '').length >= MIN_PHONE_DIGITS;
}
