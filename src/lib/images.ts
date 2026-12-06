import { randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { getConfig } from './config';
import type { Db } from './db';
import type { RaffleImage } from './images-types';

/**
 * Fotos de la causa. Los archivos van en una carpeta junto a la base (en
 * Railway, dentro del volumen) y los datos en `raffle_images`. Cada foto se
 * guarda reprocesada: así se descartan los metadatos EXIF (que pueden traer
 * la ubicación GPS) y cualquier contenido que no sea una imagen.
 */
export const MAX_IMAGES = 4;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_SIDE = 1600;
const OG_SIZE = { width: 1200, height: 630 };
const MAX_ALT = 200;
const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);
const ID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type ImageVariant = 'main' | 'og';

export type { RaffleImage } from './images-types';

export class ImageValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ImageValidationError';
  }
}

/** Carpeta de las fotos: `uploads/` junto a la base. */
export function imagesDirFor(databasePath: string): string {
  return databasePath === ':memory:' ? join(process.cwd(), 'data', 'uploads') : join(dirname(databasePath), 'uploads');
}

/** Carpeta de las fotos de este servidor. */
export function getImagesDir(): string {
  return imagesDirFor(getConfig().databasePath);
}

function fileName(id: string, variant: ImageVariant): string {
  return variant === 'main' ? `${id}.webp` : `${id}-og.jpg`;
}

function cleanAlt(alt: string | undefined): string {
  return (alt ?? '').trim().slice(0, MAX_ALT);
}

async function assertImage(buffer: Buffer): Promise<void> {
  if (buffer.length > MAX_IMAGE_BYTES) {
    throw new ImageValidationError('La foto pesa demasiado: el máximo es 8 MB.');
  }
  const format = await sharp(buffer)
    .metadata()
    .then((meta) => meta.format)
    .catch(() => undefined);
  if (!format || !ALLOWED_FORMATS.has(format)) {
    throw new ImageValidationError('Ese archivo no es una foto válida. Subí una imagen JPG, PNG o WebP.');
  }
}

export function listImages(db: Db): RaffleImage[] {
  return db
    .prepare('SELECT id, position, alt, width, height FROM raffle_images ORDER BY position')
    .all() as RaffleImage[];
}

export async function addImage(db: Db, dir: string, buffer: Buffer, alt?: string): Promise<RaffleImage> {
  await assertImage(buffer);
  if (listImages(db).length >= MAX_IMAGES) {
    throw new ImageValidationError(`Podés subir hasta ${MAX_IMAGES} fotos. Borrá una para agregar otra.`);
  }

  // rotate() aplica la orientación del celular; sharp no copia los metadatos.
  const source = sharp(buffer).rotate();
  const main = await source
    .clone()
    .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 82 })
    .toBuffer({ resolveWithObject: true });
  const og = await source.clone().resize({ ...OG_SIZE, fit: 'cover' }).jpeg({ quality: 82 }).toBuffer();

  const id = randomUUID();
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, fileName(id, 'main')), main.data);
  writeFileSync(join(dir, fileName(id, 'og')), og);

  const image: RaffleImage = {
    id,
    position: listImages(db).length,
    alt: cleanAlt(alt),
    width: main.info.width,
    height: main.info.height,
  };
  db.prepare(
    'INSERT INTO raffle_images (id, position, alt, width, height, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  ).run(image.id, image.position, image.alt, image.width, image.height, new Date().toISOString());
  return image;
}

export function updateImageAlt(db: Db, id: string, alt: string): boolean {
  return db.prepare('UPDATE raffle_images SET alt = ? WHERE id = ?').run(cleanAlt(alt), id).changes > 0;
}

/** Nuevo orden (la primera es la principal). Tiene que incluir todas las fotos, sin repetir. */
export function reorderImages(db: Db, ids: string[]): void {
  const current = new Set(listImages(db).map((image) => image.id));
  const requested = new Set(ids);
  if (requested.size !== ids.length || requested.size !== current.size || ids.some((id) => !current.has(id))) {
    throw new ImageValidationError('El orden no coincide con las fotos cargadas. Recargá la página.');
  }
  const update = db.prepare('UPDATE raffle_images SET position = ? WHERE id = ?');
  db.transaction(() => ids.forEach((id, position) => update.run(position, id)))();
}

export function deleteImage(db: Db, dir: string, id: string): boolean {
  const deleted = db.prepare('DELETE FROM raffle_images WHERE id = ?').run(id).changes > 0;
  if (!deleted) return false;
  for (const variant of ['main', 'og'] as const) rmSync(join(dir, fileName(id, variant)), { force: true });
  reorderImages(db, listImages(db).map((image) => image.id));
  return true;
}

/** Bytes de una foto, o null si el id no es válido o no existe (nunca rutas del usuario). */
export function readImageFile(dir: string, id: string, variant: ImageVariant): Buffer | null {
  if (!ID_PATTERN.test(id)) return null;
  try {
    return readFileSync(join(dir, fileName(id, variant)));
  } catch {
    return null;
  }
}
