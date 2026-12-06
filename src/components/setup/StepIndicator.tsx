import { SETUP_STEPS } from '@/lib/setup-steps';

interface StepIndicatorProps {
  current: number;
}

/** "Paso 2 de 4" con una barra de progreso y los nombres de los pasos. */
export function StepIndicator({ current }: StepIndicatorProps) {
  return (
    <nav aria-label="Pasos de la configuración">
      <p className="text-sm font-semibold text-violet-700">
        Paso {current} de {SETUP_STEPS.length}
      </p>
      <ol className="mt-2 grid grid-cols-4 gap-1.5">
        {SETUP_STEPS.map((label, index) => {
          const step = index + 1;
          const isDone = step < current;
          const isCurrent = step === current;
          return (
            <li key={label} aria-current={isCurrent ? 'step' : undefined}>
              <span
                className={`block h-1.5 rounded-full ${
                  isDone || isCurrent ? 'bg-gradient-to-r from-violet-600 to-pink-500' : 'bg-slate-200'
                }`}
              />
              <span
                className={`mt-1 hidden text-xs sm:block ${
                  isCurrent ? 'font-semibold text-slate-800' : 'text-slate-400'
                }`}
              >
                {label}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
