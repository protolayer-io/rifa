import Database from 'better-sqlite3';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { resetConfigCache } from '@/lib/config';
import { createOrder } from '@/lib/orders';
import { resetRateLimits } from '@/lib/rate-limit';

vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>();
  const db = actual.createDb(':memory:');
  return { ...actual, getDb: () => db };
});

const { getDb } = await import('@/lib/db');
const { GET } = await import('../route');
const KEY = 'clave-admin-de-prueba-larga';

function request(auth?: string): Request {
  return new Request('http://localhost/api/admin/backup', {
    headers: { 'x-forwarded-for': '1.2.3.4', ...(auth ? { authorization: `Bearer ${auth}` } : {}) },
  });
}

beforeEach(() => {
  process.env.ADMIN_KEY = KEY;
  resetConfigCache();
  resetRateLimits();
});

describe('GET /api/admin/backup', () => {
  test('sin la clave de admin responde 401', async () => {
    expect((await GET(request())).status).toBe(401);
  });

  test('descarga una copia de la base que contiene las órdenes', async () => {
    createOrder(getDb(), {
      buyerName: 'Ana',
      buyerContact: 'ana@example.com',
      numbers: [5],
      unitPriceCents: 1000,
      startNumber: 1,
      totalNumbers: 100,
      reservationMinutes: 15,
    });

    const res = await GET(request(KEY));

    expect(res.status).toBe(200);
    expect(res.headers.get('content-disposition')).toMatch(/attachment; filename="rifa-.*\.db"/);
    const dir = mkdtempSync(join(tmpdir(), 'rifa-dl-'));
    const path = join(dir, 'copia.db');
    writeFileSync(path, Buffer.from(await res.arrayBuffer()));
    const copy = new Database(path, { readonly: true });
    expect(copy.prepare('SELECT number FROM order_numbers').all()).toEqual([{ number: 5 }]);
    copy.close();
    rmSync(dir, { recursive: true, force: true });
  });
});
