/** La historia de la causa (sin dependencias de Node: sirve en el cliente). */
export interface RaffleStory {
  beneficiaryName: string | null;
  beneficiaryAge: number | null;
  beneficiaryLocation: string | null;
  story: string | null;
  highlight: string | null;
}

export const STORY_LIMITS = { name: 80, location: 80, story: 5000, highlight: 120 } as const;

export function hasStory(story: RaffleStory): boolean {
  return Object.values(story).some((value) => value !== null);
}
