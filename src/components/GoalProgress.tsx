import { goalProgress, type FundraisingGoal } from '@/lib/goal-types';
import { formatArs } from '@/lib/money';

/** "Llevamos $X de $Y" con barra; al llegar, el agradecimiento (sin cortar las ventas). */
export function GoalProgress({ goal, raisedCents }: { goal: FundraisingGoal; raisedCents: number }) {
  if (goal.goalCents === null) return null;
  const { percent, isReached } = goalProgress(raisedCents, goal.goalCents);
  return (
    <section aria-label="Meta de recaudación" className="mx-auto mt-6 max-w-md rounded-2xl bg-white/90 p-4 text-center shadow-sm ring-1 ring-violet-100">
      <p className="font-semibold text-slate-700">
        {goal.showAmount ? (
          <>
            Llevamos <span className="text-violet-700">{formatArs(raisedCents)}</span> de {formatArs(goal.goalCents)}
          </>
        ) : (
          <>Llevamos el {percent}% de la meta</>
        )}
      </p>
      <div
        className="mt-2 h-3 overflow-hidden rounded-full bg-violet-100"
        role="progressbar"
        aria-label="Avance de la meta"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
      >
        <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-violet-500 transition-all duration-700" style={{ width: `${Math.max(percent, raisedCents > 0 ? 2 : 0)}%` }} />
      </div>
      {goal.showAmount && <p className="mt-1 text-xs text-slate-400">{percent}%</p>}
      {isReached && <p className="mt-2 font-semibold text-emerald-700">🎉 ¡Llegamos a la meta! Gracias</p>}
    </section>
  );
}
