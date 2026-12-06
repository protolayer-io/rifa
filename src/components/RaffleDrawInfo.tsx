import { formatDrawDate, type RaffleDraw } from '@/lib/draw-types';

interface RaffleDrawInfoProps {
  draw: RaffleDraw;
  isSalesClosed: boolean;
  isDrawToday: boolean;
}

/** Premio, fecha del sorteo y, cuando está, el número ganador. */
export function RaffleDrawInfo({ draw, isSalesClosed, isDrawToday }: RaffleDrawInfoProps) {
  if (!draw.prize && !draw.drawAt && draw.winningNumber === null) return null;
  return (
    <section aria-label="Premio y sorteo" className="mx-auto mt-6 max-w-2xl space-y-3 text-center">
      {draw.winningNumber !== null && (
        <div className="rounded-3xl bg-gradient-to-r from-amber-400 to-pink-500 px-6 py-5 text-white shadow-lg">
          <p className="text-sm font-semibold uppercase tracking-wider">🎉 Número ganador</p>
          <p className="mt-1 text-5xl font-extrabold">{draw.winningNumber}</p>
          <p className="mt-1 text-sm opacity-90">¡Gracias a todos por ayudar!</p>
        </div>
      )}
      {isDrawToday && (
        <p className="rounded-2xl bg-amber-100 px-4 py-3 font-semibold text-amber-900">🎯 ¡Hoy es el sorteo!</p>
      )}
      {draw.winningNumber === null && isSalesClosed && (
        <p className="rounded-2xl bg-slate-100 px-4 py-3 font-semibold text-slate-700">
          Las ventas cerraron. ¡Gracias por participar!
        </p>
      )}
      {(draw.prize || draw.drawAt) && (
        <div className="rounded-3xl bg-white/90 p-5 shadow-sm ring-1 ring-violet-100">
          {draw.prize && (
            <p className="text-lg text-slate-700">
              🎁 <span className="font-semibold">Premio:</span> {draw.prize}
            </p>
          )}
          {draw.drawAt && (
            <p className="mt-1 text-slate-600">
              📅 <span className="font-semibold">Sorteo:</span> {formatDrawDate(draw.drawAt)} (hora de Argentina)
            </p>
          )}
          {draw.drawMethod && <p className="mt-1 text-sm text-slate-500">{draw.drawMethod}</p>}
        </div>
      )}
    </section>
  );
}
