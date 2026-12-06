import { randomUUID } from 'node:crypto';
import type { Db } from './db';
import { UPDATE_MAX_LENGTH, type RaffleUpdate } from './updates-types';

export * from './updates-types';

export class UpdateValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'UpdateValidationError';
  }
}

export interface UpdateInput {
  body: string;
  imageId?: string | null;
}

interface Row {
  id: string;
  body: string;
  created_at: string;
  edited_at: string | null;
  image_id: string | null;
  alt: string | null;
  width: number | null;
  height: number | null;
}

function validate(db: Db, input: UpdateInput): { body: string; imageId: string | null } {
  const body = typeof input.body === 'string' ? input.body.trim() : '';
  if (!body) throw new UpdateValidationError('Escribí la novedad');
  if (body.length > UPDATE_MAX_LENGTH) throw new UpdateValidationError(`La novedad: máximo ${UPDATE_MAX_LENGTH} caracteres`);
  const imageId = input.imageId || null;
  if (imageId && !db.prepare('SELECT 1 FROM raffle_images WHERE id = ?').get(imageId)) {
    throw new UpdateValidationError('Esa foto ya no existe. Elegí otra.');
  }
  return { body, imageId };
}

const SELECT = `SELECT u.id, u.body, u.created_at, u.edited_at, i.id AS image_id, i.alt, i.width, i.height
  FROM raffle_updates u LEFT JOIN raffle_images i ON i.id = u.image_id`;

const toUpdate = (row: Row): RaffleUpdate => ({
  id: row.id,
  body: row.body,
  // LEFT JOIN: si la foto se borró, la novedad queda sin foto.
  image: row.image_id ? { id: row.image_id, alt: row.alt ?? '', width: row.width ?? 0, height: row.height ?? 0 } : null,
  createdAt: row.created_at,
  editedAt: row.edited_at,
});

export function listUpdates(db: Db): RaffleUpdate[] {
  return (db.prepare(`${SELECT} ORDER BY u.created_at DESC, u.rowid DESC`).all() as Row[]).map(toUpdate);
}

function getUpdate(db: Db, id: string): RaffleUpdate | null {
  const row = db.prepare(`${SELECT} WHERE u.id = ?`).get(id) as Row | undefined;
  return row ? toUpdate(row) : null;
}

export function createUpdate(db: Db, input: UpdateInput, now: Date = new Date()): RaffleUpdate {
  const { body, imageId } = validate(db, input);
  const id = randomUUID();
  db.prepare('INSERT INTO raffle_updates (id, body, image_id, created_at) VALUES (?, ?, ?, ?)').run(id, body, imageId, now.toISOString());
  return getUpdate(db, id)!;
}

export function updateUpdate(db: Db, id: string, input: UpdateInput, now: Date = new Date()): RaffleUpdate | null {
  const { body, imageId } = validate(db, input);
  const result = db
    .prepare('UPDATE raffle_updates SET body = ?, image_id = ?, edited_at = ? WHERE id = ?')
    .run(body, imageId, now.toISOString(), id);
  return result.changes ? getUpdate(db, id) : null;
}

export function deleteUpdate(db: Db, id: string): boolean {
  return db.prepare('DELETE FROM raffle_updates WHERE id = ?').run(id).changes > 0;
}
