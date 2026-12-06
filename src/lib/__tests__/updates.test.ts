import sharp from 'sharp';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, test } from 'vitest';
import { createDb } from '../db';
import { addImage, deleteImage } from '../images';
import { createUpdate, deleteUpdate, listUpdates, UpdateValidationError, updateUpdate } from '../updates';

const T0 = new Date('2026-12-01T12:00:00Z');
const T1 = new Date('2026-12-03T12:00:00Z');

describe('novedades', () => {
  test('crear y listar de la más nueva a la más vieja', () => {
    const db = createDb(':memory:');
    createUpdate(db, { body: 'Primera' }, T0);
    createUpdate(db, { body: '  Segunda  ' }, T1);
    expect(listUpdates(db).map((u) => [u.body, u.createdAt])).toEqual([
      ['Segunda', T1.toISOString()],
      ['Primera', T0.toISOString()],
    ]);
  });

  test('editar cambia el texto y guarda la fecha de edición; borrar', () => {
    const db = createDb(':memory:');
    const update = createUpdate(db, { body: 'Hola' }, T0);
    expect(updateUpdate(db, update.id, { body: 'Hola de nuevo' }, T1)).toMatchObject({ body: 'Hola de nuevo', createdAt: T0.toISOString(), editedAt: T1.toISOString() });
    expect(updateUpdate(db, 'no-existe', { body: 'x' })).toBeNull();
    expect(deleteUpdate(db, update.id)).toBe(true);
    expect(deleteUpdate(db, update.id)).toBe(false);
    expect(listUpdates(db)).toEqual([]);
  });

  test.each([
    [{ body: '   ' }, /Escribí/],
    [{ body: 'x'.repeat(3001) }, /3000/],
    [{ body: 'ok', imageId: 'no-existe' }, /foto/],
  ])('valida %j', (input, message) => {
    const db = createDb(':memory:');
    expect(() => createUpdate(db, input)).toThrow(UpdateValidationError);
    expect(() => createUpdate(db, input)).toThrow(message);
  });

  test('foto opcional de las fotos de la rifa; si se borra la foto, la novedad queda sin foto', async () => {
    const db = createDb(':memory:');
    const dir = mkdtempSync(join(tmpdir(), 'rifa-novedades-'));
    const png = await sharp({ create: { width: 40, height: 30, channels: 3, background: '#fff' } }).png().toBuffer();
    const image = await addImage(db, dir, png, 'Ana en el hospital');
    createUpdate(db, { body: 'Con foto', imageId: image.id });
    expect(listUpdates(db)[0].image).toMatchObject({ id: image.id, alt: 'Ana en el hospital', width: 40, height: 30 });
    deleteImage(db, dir, image.id);
    expect(listUpdates(db)[0].image).toBeNull();
  });
});
