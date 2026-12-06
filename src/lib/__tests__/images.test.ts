import { existsSync, mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { beforeEach, describe, expect, test } from 'vitest';
import { createDb, type Db } from '../db';
import {
  addImage,
  deleteImage,
  ImageValidationError,
  listImages,
  MAX_IMAGES,
  MAX_IMAGE_BYTES,
  readImageFile,
  reorderImages,
  updateImageAlt,
} from '../images';

let db: Db;

function stored(id: string, variant: 'main' | 'og'): Buffer {
  const file = readImageFile(dir, id, variant);
  if (!file) throw new Error(`No existe ${id} ${variant}`);
  return file;
}
let dir: string;

function png(width = 2400, height = 1800): Promise<Buffer> {
  return sharp({ create: { width, height, channels: 3, background: '#a855f7' } }).png().toBuffer();
}

beforeEach(() => {
  db = createDb(':memory:');
  dir = mkdtempSync(join(tmpdir(), 'rifa-img-'));
});

describe('addImage', () => {
  test('redimensiona, convierte a WebP, guarda la vista previa y la registra en orden', async () => {
    const image = await addImage(db, dir, await png(), 'La causa');

    const files = readdirSync(dir).sort();
    expect(files).toEqual([`${image.id}-og.jpg`, `${image.id}.webp`]);
    const meta = await sharp(stored(image.id, 'main')).metadata();
    expect(meta.format).toBe('webp');
    expect(Math.max(meta.width ?? 0, meta.height ?? 0)).toBe(1600);
    const og = await sharp(stored(image.id, 'og')).metadata();
    expect([og.format, og.width, og.height]).toEqual(['jpeg', 1200, 630]);
    expect(listImages(db)).toEqual([expect.objectContaining({ id: image.id, alt: 'La causa', position: 0 })]);
  });

  test('borra los metadatos EXIF (por ejemplo la ubicación GPS)', async () => {
    const withExif = await sharp(await png(400, 300))
      .jpeg()
      .withExif({ IFD0: { Copyright: 'secreto' }, IFD3: { GPSLatitudeRef: 'S' } })
      .toBuffer();
    expect((await sharp(withExif).metadata()).exif).toBeDefined();

    const image = await addImage(db, dir, withExif);

    expect((await sharp(stored(image.id, 'main')).metadata()).exif).toBeUndefined();
    expect((await sharp(stored(image.id, 'og')).metadata()).exif).toBeUndefined();
  });

  test('no agranda una foto chica', async () => {
    const image = await addImage(db, dir, await png(500, 400));
    const meta = await sharp(stored(image.id, 'main')).metadata();
    expect([meta.width, meta.height]).toEqual([500, 400]);
  });

  test('rechaza lo que no es una imagen aunque diga serlo', async () => {
    await expect(addImage(db, dir, Buffer.from('<svg onload=alert(1)>'))).rejects.toThrow(ImageValidationError);
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>');
    await expect(addImage(db, dir, svg)).rejects.toThrow(/JPG, PNG o WebP/);
    expect(listImages(db)).toEqual([]);
  });

  test('rechaza archivos demasiado grandes', async () => {
    await expect(addImage(db, dir, Buffer.alloc(MAX_IMAGE_BYTES + 1))).rejects.toThrow(/8 MB/);
  });

  test(`no permite más de ${MAX_IMAGES} fotos`, async () => {
    const small = await png(50, 50);
    for (let i = 0; i < MAX_IMAGES; i++) await addImage(db, dir, small);
    await expect(addImage(db, dir, small)).rejects.toThrow(/hasta 4 fotos/);
  });

  test('limita el largo del texto alternativo', async () => {
    const image = await addImage(db, dir, await png(50, 50), 'x'.repeat(500));
    expect(listImages(db)[0].alt.length).toBeLessThanOrEqual(200);
    expect(image.alt.length).toBeLessThanOrEqual(200);
  });
});

describe('ordenar, editar y borrar', () => {
  test('reordena; la primera es la principal', async () => {
    const small = await png(50, 50);
    const [a, b, c] = [await addImage(db, dir, small), await addImage(db, dir, small), await addImage(db, dir, small)];

    reorderImages(db, [c.id, a.id, b.id]);

    expect(listImages(db).map((i) => i.id)).toEqual([c.id, a.id, b.id]);
  });

  test('reordenar exige exactamente las fotos que hay', async () => {
    const small = await png(50, 50);
    const a = await addImage(db, dir, small);
    await addImage(db, dir, small);
    expect(() => reorderImages(db, [a.id])).toThrow(ImageValidationError);
    expect(() => reorderImages(db, [a.id, a.id])).toThrow(ImageValidationError);
  });

  test('edita el texto alternativo', async () => {
    const image = await addImage(db, dir, await png(50, 50));
    updateImageAlt(db, image.id, '  Foto del comedor  ');
    expect(listImages(db)[0].alt).toBe('Foto del comedor');
  });

  test('borrar quita los archivos y compacta el orden', async () => {
    const small = await png(50, 50);
    const a = await addImage(db, dir, small);
    const b = await addImage(db, dir, small);

    expect(deleteImage(db, dir, a.id)).toBe(true);

    expect(existsSync(join(dir, `${a.id}.webp`))).toBe(false);
    expect(existsSync(join(dir, `${a.id}-og.jpg`))).toBe(false);
    expect(listImages(db)).toEqual([expect.objectContaining({ id: b.id, position: 0 })]);
    expect(deleteImage(db, dir, a.id)).toBe(false);
  });

  test('readImageFile no acepta ids que no sean UUID (sin rutas)', () => {
    expect(readImageFile(dir, '../../etc/passwd', 'main')).toBeNull();
    expect(readImageFile(dir, '00000000-0000-4000-8000-000000000000', 'main')).toBeNull();
  });
});
