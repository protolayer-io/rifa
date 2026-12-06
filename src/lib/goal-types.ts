/** Meta de recaudación (sin dependencias de Node: sirve en el cliente). */
export interface FundraisingGoal {
  goalCents: number | null;
  /** Mostrar "Llevamos $X de $Y"; si no, solo el porcentaje. */
  showAmount: boolean;
}

export function goalProgress(raisedCents: number, goalCents: number): { percent: number; isReached: boolean } {
  const isReached = raisedCents >= goalCents;
  return { percent: isReached ? 100 : Math.floor((raisedCents / goalCents) * 100), isReached };
}
