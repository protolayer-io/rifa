const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Valida el `?order=` con el que Mercado Pago vuelve al sitio. */
export function parseOrderIdParam(value: string | string[] | undefined): string | null {
  return typeof value === 'string' && UUID_RE.test(value) ? value : null;
}
