import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { authenticate, createAdminUser, createSession, getSession } from '@/lib/auth';
import { resetConfigCache } from '@/lib/config';
import type { Db } from '@/lib/db';
import { resetRateLimits } from '@/lib/rate-limit';
import { getRaffleSettings, invalidateSettingsCache, saveRaffleSettings } from '@/lib/settings';

vi.mock('@/lib/db', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/lib/db')>();
  const holder = { db: actual.createDb(':memory:') };
  return { ...actual, getDb: () => holder.db, __holder: holder };
});

const dbModule = (await import('@/lib/db')) as unknown as {
  createDb: (p: string) => Db;
  __holder: { db: Db };
};
const { POST: PUBLISH } = await import('../publish/route');
const { POST: PASSWORD } = await import('../password/route');

const ORIGIN = 'http://localhost';
let token: string;
const db = () => dbModule.__holder.db;

function post(path: string, body: object, cookie = `rifa_session=${token}`): NextRequest {
  return new NextRequest(`${ORIGIN}${path}`, {
    method: 'POST',
    headers: { cookie, origin: ORIGIN, 'content-type': 'application/json', 'x-forwarded-for': '1.2.3.4' },
    body: JSON.stringify(body),
  });
}

beforeEach(async () => {
  process.env.MP_ACCESS_TOKEN = 'APP_USR-del-dueno';
  process.env.ADMIN_KEY = 'clave-admin-de-prueba-larga';
  resetConfigCache();
  resetRateLimits();
  invalidateSettingsCache();
  dbModule.__holder.db = dbModule.createDb(':memory:');
  const user = await createAdminUser(db(), 'org@example.com', 'clave-segura-123');
  token = createSession(db(), user.id);
  saveRaffleSettings(db(), { raffleName: 'Rifa', pricePerNumberArs: 100, startNumber: 1, totalNumbers: 10 });
});

describe('POST /api/admin/publish (pausar / reanudar)', () => {
  test('pausa y reanuda las ventas sin borrar nada', async () => {
    expect((await PUBLISH(post('/api/admin/publish', { published: true }))).status).toBe(200);
    expect(getRaffleSettings(db())?.publishedAt).not.toBeNull();

    expect((await PUBLISH(post('/api/admin/publish', { published: false }))).status).toBe(200);
    expect(getRaffleSettings(db())).toMatchObject({ publishedAt: null, raffleName: 'Rifa' });
  });

  test('no reanuda sin Mercado Pago conectado', async () => {
    delete process.env.MP_ACCESS_TOKEN;
    resetConfigCache();
    const res = await PUBLISH(post('/api/admin/publish', { published: true }));
    expect(res.status).toBe(409);
    expect((await res.json()).error).toMatch(/Mercado Pago/);
  });

  test('valida el body', async () => {
    expect((await PUBLISH(post('/api/admin/publish', { published: 'si' }))).status).toBe(400);
  });
});

describe('POST /api/admin/password', () => {
  const VALID = {
    currentPassword: 'clave-segura-123',
    newPassword: 'clave-nueva-4567',
    newPasswordConfirm: 'clave-nueva-4567',
  };

  test('cambia la contraseña, cierra las otras sesiones y mantiene la actual', async () => {
    const other = createSession(db(), 1);

    const res = await PASSWORD(post('/api/admin/password', VALID));

    expect(res.status).toBe(200);
    expect(await authenticate(db(), 'org@example.com', 'clave-nueva-4567')).not.toBeNull();
    expect(getSession(db(), other)).toBeNull();
    const renewed = (res.headers.get('set-cookie') ?? '').match(/rifa_session=([^;]+)/)?.[1] ?? '';
    expect(getSession(db(), renewed)).not.toBeNull();
  });

  test('con la contraseña actual incorrecta no cambia nada', async () => {
    const res = await PASSWORD(post('/api/admin/password', { ...VALID, currentPassword: 'mal' }));
    expect(res.status).toBe(401);
    expect(await authenticate(db(), 'org@example.com', 'clave-segura-123')).not.toBeNull();
  });

  test('valida la nueva contraseña', async () => {
    const res = await PASSWORD(
      post('/api/admin/password', { ...VALID, newPassword: 'corta', newPasswordConfirm: 'corta' }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/10 caracteres/);
  });

  test('con la clave de emergencia del dueño no hay contraseña que cambiar', async () => {
    const ownerToken = createSession(db(), null);
    const res = await PASSWORD(post('/api/admin/password', VALID, `rifa_session=${ownerToken}`));
    expect(res.status).toBe(409);
  });
});
