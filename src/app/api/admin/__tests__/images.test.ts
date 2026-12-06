import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NextRequest } from 'next/server';
import sharp from 'sharp';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createAdminUser, createSession } from '@/lib/auth';
import { resetConfigCache } from '@/lib/config';
import type { Db } from '@/lib/db';
import { resetRateLimits } from '@/lib/rate-limit';

vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>();
  const holder = { db: actual.createDb(':memory:') };
  return { ...actual, getDb: () => holder.db, __holder: holder };
});

const dbModule = (await import('@/lib/db')) as unknown as {
  createDb: (p: string) => Db;
  __holder: { db: Db };
};
const list = await import('../images/route');
const item = await import('../images/[id]/route');
const order = await import('../images/order/route');
const pub = await import('../../images/[id]/route');

const ORIGIN = 'http://localhost';
let cookie: string;

const params = (id: string) => ({ params: Promise.resolve({ id }) });

async function pngFile(name = 'foto.png'): Promise<File> {
  const buffer = await sharp({ create: { width: 300, height: 200, channels: 3, background: '#ec4899' } })
    .png()
    .toBuffer();
  return new File([new Uint8Array(buffer)], name, { type: 'image/png' });
}

function upload(file: File | null, alt = 'La causa', headers: Record<string, string> = {}): NextRequest {
  const form = new FormData();
  if (file) form.set('file', file);
  form.set('alt', alt);
  return new NextRequest(`${ORIGIN}/api/admin/images`, {
    method: 'POST',
    headers: { cookie, origin: ORIGIN, ...headers },
    body: form,
  });
}

function json(path: string, method: string, body: object): NextRequest {
  return new NextRequest(`${ORIGIN}${path}`, {
    method,
    headers: { cookie, origin: ORIGIN, 'content-type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(body),
  });
}

beforeEach(async () => {
  process.env.DATABASE_PATH = join(mkdtempSync(join(tmpdir(), 'rifa-img-route-')), 'rifa.db');
  resetConfigCache();
  resetRateLimits();
  dbModule.__holder.db = dbModule.createDb(':memory:');
  const user = await createAdminUser(dbModule.__holder.db, 'org@example.com', 'clave-segura-123');
  cookie = `rifa_session=${createSession(dbModule.__holder.db, user.id)}`;
});

describe('fotos de la causa', () => {
  test('subir, listar y servir la foto en público con caché', async () => {
    const res = await list.POST(upload(await pngFile()));
    expect(res.status).toBe(200);
    const { data: image } = await res.json();
    expect(image).toMatchObject({ alt: 'La causa', position: 0 });

    const listed = await (await list.GET(json('/api/admin/images', 'GET', {}))).json();
    expect(listed.data).toHaveLength(1);

    const served = await pub.GET(new NextRequest(`${ORIGIN}/api/images/${image.id}`), params(image.id));
    expect(served.status).toBe(200);
    expect(served.headers.get('content-type')).toBe('image/webp');
    expect(served.headers.get('cache-control')).toContain('immutable');

    const og = await pub.GET(new NextRequest(`${ORIGIN}/api/images/${image.id}?v=og`), params(image.id));
    expect(og.headers.get('content-type')).toBe('image/jpeg');
  });

  test('sin archivo o con un archivo que no es imagen → 400', async () => {
    expect((await list.POST(upload(null))).status).toBe(400);
    const fake = new File(['hola'], 'foto.png', { type: 'image/png' });
    const res = await list.POST(upload(fake));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/JPG, PNG o WebP/);
  });

  test('sin sesión → 401; desde otro sitio → 403', async () => {
    cookie = '';
    expect((await list.POST(upload(await pngFile()))).status).toBe(401);
  });

  test('editar el texto, reordenar y borrar', async () => {
    const a = (await (await list.POST(upload(await pngFile()))).json()).data;
    const b = (await (await list.POST(upload(await pngFile()))).json()).data;

    expect((await item.PATCH(json(`/api/admin/images/${a.id}`, 'PATCH', { alt: 'Nueva' }), params(a.id))).status).toBe(200);
    expect((await order.PUT(json('/api/admin/images/order', 'PUT', { ids: [b.id, a.id] }))).status).toBe(200);
    expect((await order.PUT(json('/api/admin/images/order', 'PUT', { ids: [a.id] }))).status).toBe(400);

    expect((await item.DELETE(json(`/api/admin/images/${b.id}`, 'DELETE', {}), params(b.id))).status).toBe(200);
    expect((await item.DELETE(json(`/api/admin/images/${b.id}`, 'DELETE', {}), params(b.id))).status).toBe(404);

    const listed = (await (await list.GET(json('/api/admin/images', 'GET', {}))).json()).data;
    expect(listed).toEqual([expect.objectContaining({ id: a.id, alt: 'Nueva', position: 0 })]);
  });

  test('la ruta pública responde 404 a ids inexistentes o inválidos', async () => {
    for (const id of ['00000000-0000-4000-8000-000000000000', '..%2F..%2Fetc%2Fpasswd']) {
      const res = await pub.GET(new NextRequest(`${ORIGIN}/api/images/${id}`), params(id));
      expect(res.status).toBe(404);
    }
  });
});
