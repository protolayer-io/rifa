/**
 * IP del cliente según cuántos proxies propios hay delante de la app
 * (`TRUSTED_PROXY_HOPS`). Cada proxy agrega un salto al final de
 * `x-forwarded-for`; los saltos anteriores los puede falsificar el cliente.
 * Con 0 no se confía en el header y se devuelve null.
 */
export function getClientIp(headers: Headers, trustedProxyHops: number): string | null {
  if (trustedProxyHops <= 0) return null;
  const hops = (headers.get('x-forwarded-for') ?? '')
    .split(',')
    .map((hop) => hop.trim())
    .filter(Boolean);
  return hops.length >= trustedProxyHops ? hops[hops.length - trustedProxyHops] : null;
}
