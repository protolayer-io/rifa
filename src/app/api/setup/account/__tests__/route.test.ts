import { NextRequest } from 'next/server';
import { beforeEach, describe, expect, test, vi } from 'vitest';
import { hasAdminUser } from '@/lib/auth';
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
const { POST } = await import('../route');

const ORIGIN = 'http://localhost';
const VALID = {
  code: 'codigo-del-dueno',
  email: 'org@example.com',
  password: 'clave-segura-123',
  passwordConfirm: 'clave-segura-123',
};

function request(body: object, ip = '1.2.3.4', origin = ORIGIN): NextRequest {
  return new NextRequest(`${ORIGIN}/api/setup/account`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin, 'x-forwarded-for': ip },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  process.env.SETUP_CODE = 'codigo-del-dueno';
  resetConfigCache();
  resetRateLimits();
  dbModule.__holder.db = dbModule.createDb(':memory:');
});

describe('POST /api/setup/account', () => {
  test('con el código correcto crea la cuenta e inicia sesión', async () => {
    const res = await POST(request(VALID));

    expect(res.status).toBe(201);
    expect(res.headers.get('set-cookie')).toMatch(/^rifa_session=/);
    expect(hasAdminUser(dbModule.__holder.db)).toBe(true);
  });

  test('con un código incorrecto responde un error claro y no crea nada', async () => {
    const res = await POST(request({ ...VALID, code: 'otro' }));

    expect(res.status).toBe(401);
    expect((await res.json()).error).toMatch(/código de acceso no es correcto/);
    expect(hasAdminUser(dbModule.__holder.db)).toBe(false);
  });

  test('después de creada la cuenta, otro visitante con el código no puede crear otra', async () => {
    await POST(request(VALID));
    const res = await POST(request({ ...VALID, email: 'intruso@example.com' }, '9.9.9.9'));

    expect(res.status).toBe(409);
  });

  test('limita los intentos con código incorrecto por IP', async () => {
    for (let i = 0; i < 10; i++) await POST(request({ ...VALID, code: `mal-${i}` }));
    expect((await POST(request(VALID))).status).toBe(429);
  });

  test('sin SETUP_CODE configurado avisa al dueño', async () => {
    delete process.env.SETUP_CODE;
    resetConfigCache();
    const res = await POST(request(VALID));
    expect(res.status).toBe(503);
    expect((await res.json()).error).toMatch(/SETUP_CODE/);
  });

  test('valida la contraseña', async () => {
    const res = await POST(request({ ...VALID, passwordConfirm: 'distinta-123' }));
    expect(res.status).toBe(400);
    expect((await res.json()).error).toMatch(/no coinciden/);
  });

  test('rechaza pedidos desde otro sitio', async () => {
    expect((await POST(request(VALID, '1.2.3.4', 'https://malo.example'))).status).toBe(403);
  });
});
