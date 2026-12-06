import Database from 'better-sqlite3';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, test } from 'vitest';
import { createDb } from '../db';

let dir: string | null = null;

afterEach(() => {
  if (dir) rmSync(dir, { recursive: true, force: true });
  dir = null;
});

describe('createDb', () => {
  test('agrega las columnas nuevas a una base creada con el esquema anterior', () => {
    dir = mkdtempSync(join(tmpdir(), 'rifa-db-'));
    const path = join(dir, 'old.db');
    const old = new Database(path);
    old.exec(`CREATE TABLE orders (
      id TEXT PRIMARY KEY, buyer_name TEXT NOT NULL, buyer_contact TEXT NOT NULL,
      status TEXT NOT NULL, unit_price INTEGER NOT NULL, total_amount INTEGER NOT NULL,
      numbers_json TEXT NOT NULL, mp_preference_id TEXT, mp_payment_id TEXT,
      created_at TEXT NOT NULL, expires_at TEXT, paid_at TEXT)`);
    old.close();

    const db = createDb(path);
    const columns = (db.prepare('PRAGMA table_info(orders)').all() as { name: string }[]).map(
      (c) => c.name,
    );
    db.close();

    expect(columns).toEqual(expect.arrayContaining(['client_ip', 'contact_key']));
  });
});
