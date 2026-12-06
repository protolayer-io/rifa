import type { RaffleImage } from './images-types';

/** Novedad de la causa (sin dependencias de Node: sirve en el cliente). */
export interface RaffleUpdate {
  id: string;
  body: string;
  image: Pick<RaffleImage, 'id' | 'alt' | 'width' | 'height'> | null;
  createdAt: string;
  editedAt: string | null;
}

export const UPDATE_MAX_LENGTH = 3000;

/** Ancla de la novedad en la página pública. */
export const updateAnchor = (id: string) => `novedad-${id}`;
