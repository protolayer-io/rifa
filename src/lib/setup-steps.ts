/** Pasos del asistente (también los usa el navegador). */
export const SETUP_STEPS = [
  'Tu cuenta',
  'Datos de la rifa',
  'Mercado Pago',
  'Revisar y publicar',
] as const;
export type SetupStep = 1 | 2 | 3 | 4;
