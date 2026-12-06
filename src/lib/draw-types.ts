/** Premio y sorteo (sin dependencias de Node: sirve en el cliente). */
export interface RaffleDraw {
  prize: string | null;
  /** Fecha y hora del sorteo en ISO (UTC). */
  drawAt: string | null;
  drawMethod: string | null;
  /** Cerrar las ventas solas a la hora del sorteo. */
  autoPause: boolean;
  winningNumber: number | null;
}

export const DRAW_LIMITS = { prize: 300, method: 200 } as const;
export const DRAW_TIME_ZONE = 'America/Argentina/Buenos_Aires';
/** Argentina no tiene horario de verano: siempre UTC-3. */
const AR_OFFSET = '-03:00';
const AR_OFFSET_MS = 3 * 60 * 60 * 1000;
const LOCAL_INPUT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

export class DrawValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DrawValidationError';
  }
}

/** Valor de un `<input type="datetime-local">` (hora argentina) → ISO UTC. */
export function localInputToIso(value: string): string {
  const date = new Date(`${value}:00${AR_OFFSET}`);
  if (!LOCAL_INPUT.test(value) || Number.isNaN(date.getTime())) {
    throw new DrawValidationError('Revisá la fecha y hora del sorteo');
  }
  return date.toISOString();
}

/** ISO UTC → valor para `<input type="datetime-local">` en hora argentina. */
export function isoToLocalInput(iso: string): string {
  return new Date(new Date(iso).getTime() - AR_OFFSET_MS).toISOString().slice(0, 16);
}

export function formatDrawDate(iso: string): string {
  return new Intl.DateTimeFormat('es-AR', {
    dateStyle: 'full',
    timeStyle: 'short',
    hourCycle: 'h23',
    timeZone: DRAW_TIME_ZONE,
  }).format(new Date(iso));
}

/** Las ventas cierran a la hora del sorteo (si está activado) o al cargar el ganador. */
export function isSalesClosedByDraw(draw: RaffleDraw, now: Date = new Date()): boolean {
  if (draw.winningNumber !== null) return true;
  return draw.autoPause && draw.drawAt !== null && now.getTime() >= new Date(draw.drawAt).getTime();
}

/** El sorteo es hoy (en hora argentina) y todavía no hay ganador. */
export function isDrawToday(draw: RaffleDraw, now: Date = new Date()): boolean {
  if (!draw.drawAt || draw.winningNumber !== null) return false;
  const day = (d: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: DRAW_TIME_ZONE }).format(d);
  return day(new Date(draw.drawAt)) === day(now);
}
