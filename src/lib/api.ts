import { timingSafeEqual } from 'node:crypto';
import { NextResponse } from 'next/server';
import { getConfig } from './config';

/** Sobre estándar de respuesta: { ok, data, error }. */
export function ok<T>(data: T, init?: ResponseInit): NextResponse {
  return NextResponse.json({ ok: true, data, error: null }, init);
}

export function fail(error: string, status: number): NextResponse {
  return NextResponse.json({ ok: false, data: null, error }, { status });
}

export function isAdminAuthorized(request: Request): boolean {
  const { adminKey } = getConfig();
  if (!adminKey) return false;
  const header = request.headers.get('authorization') ?? '';
  const provided = header.startsWith('Bearer ') ? header.slice(7) : '';
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(adminKey, 'utf8');
  return a.length === b.length && timingSafeEqual(a, b);
}
