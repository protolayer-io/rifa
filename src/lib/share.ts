/** Mensaje para compartir la rifa (WhatsApp, compartir nativo). Sin dependencias de Node. */

const MAX_DESCRIPTION = 160;

export interface ShareInput {
  raffleName: string;
  description?: string | null;
  url: string;
}

function shorten(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max - 1).trimEnd()}…`;
}

export function buildShareMessage({ raffleName, description, url }: ShareInput): string {
  const lines = [`🎟️ ¡Participá de ${raffleName}!`];
  const cause = description?.trim();
  if (cause) lines.push(shorten(cause, MAX_DESCRIPTION));
  lines.push(`Elegí tus números acá: ${url}`);
  return lines.join('\n');
}

export function whatsappShareUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`;
}
