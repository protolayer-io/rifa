import { z } from 'zod';
import type { Db } from './db';
import { STORY_LIMITS, type RaffleStory } from './story-types';

export { hasStory, STORY_LIMITS, type RaffleStory } from './story-types';

export class StoryValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'StoryValidationError';
  }
}

const optionalText = (max: number, label: string) =>
  z
    .string()
    .max(max * 2, `${label}: máximo ${max} caracteres`)
    .optional()
    .nullable()
    .transform((value) => value?.trim() || null)
    .refine((value) => value === null || value.length <= max, `${label}: máximo ${max} caracteres`);

export const storyInputSchema = z.object({
  beneficiaryName: optionalText(STORY_LIMITS.name, 'Nombre'),
  beneficiaryAge: z
    .number({ message: 'La edad tiene que ser un número' })
    .int('La edad tiene que ser un número entero')
    .min(0, 'Revisá la edad')
    .max(130, 'Revisá la edad')
    .optional()
    .nullable()
    .transform((value) => value ?? null),
  beneficiaryLocation: optionalText(STORY_LIMITS.location, 'Ciudad o país'),
  story: optionalText(STORY_LIMITS.story, 'La historia'),
  highlight: optionalText(STORY_LIMITS.highlight, 'Frase destacada'),
});

export type StoryInput = z.input<typeof storyInputSchema>;

interface StoryRow {
  beneficiary_name: string | null;
  beneficiary_age: number | null;
  beneficiary_location: string | null;
  story: string | null;
  highlight: string | null;
}

export function getStory(db: Db): RaffleStory {
  const row = db.prepare('SELECT * FROM raffle_story WHERE id = 1').get() as StoryRow | undefined;
  return {
    beneficiaryName: row?.beneficiary_name ?? null,
    beneficiaryAge: row?.beneficiary_age ?? null,
    beneficiaryLocation: row?.beneficiary_location ?? null,
    story: row?.story ?? null,
    highlight: row?.highlight ?? null,
  };
}

/** Valida y guarda la historia completa (lo que no viene queda vacío). */
export function saveStory(db: Db, input: StoryInput, now: Date = new Date()): RaffleStory {
  const parsed = storyInputSchema.safeParse(input);
  if (!parsed.success) throw new StoryValidationError(parsed.error.issues[0]?.message ?? 'Datos inválidos');
  const story = parsed.data;
  db.prepare(
    `INSERT INTO raffle_story (id, beneficiary_name, beneficiary_age, beneficiary_location, story, highlight, updated_at)
     VALUES (1, ?, ?, ?, ?, ?, ?)
     ON CONFLICT (id) DO UPDATE SET
       beneficiary_name = excluded.beneficiary_name, beneficiary_age = excluded.beneficiary_age,
       beneficiary_location = excluded.beneficiary_location, story = excluded.story,
       highlight = excluded.highlight, updated_at = excluded.updated_at`,
  ).run(
    story.beneficiaryName,
    story.beneficiaryAge,
    story.beneficiaryLocation,
    story.story,
    story.highlight,
    now.toISOString(),
  );
  return story;
}
