import Database from 'better-sqlite3';
import { describe, expect, test } from 'vitest';
import { latestVersion, MIGRATIONS, runMigrations } from '../migrations';

const ORIGINAL_SCHEMA = `
CREATE TABLE orders (
  id TEXT PRIMARY KEY, buyer_name TEXT NOT NULL, buyer_contact TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','paid','expired','cancelled','conflict')),
  unit_price INTEGER NOT NULL, total_amount INTEGER NOT NULL, numbers_json TEXT NOT NULL,
  mp_preference_id TEXT, mp_payment_id TEXT, created_at TEXT NOT NULL,
  expires_at TEXT, paid_at TEXT);
CREATE TABLE order_numbers (
  number INTEGER PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE);`;

function columns(db: Database.Database, table: string): string[] {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map(
    (c) => c.name,
  );
}

describe('runMigrations', () => {
  test('una base nueva queda en la última versión con todo el esquema', () => {
    const db = new Database(':memory:');

    const applied = runMigrations(db);

    expect(applied).toBe(MIGRATIONS.length);
    expect(db.pragma('user_version', { simple: true })).toBe(latestVersion());
    expect(columns(db, 'orders')).toEqual(
      expect.arrayContaining(['id', 'status', 'client_ip', 'contact_key']),
    );
    expect(columns(db, 'order_numbers')).toEqual(['number', 'order_id']);
  });

  test('una base con el esquema original migra sin perder órdenes', () => {
    const db = new Database(':memory:');
    db.exec(ORIGINAL_SCHEMA);
    db.prepare(
      `INSERT INTO orders (id, buyer_name, buyer_contact, status, unit_price, total_amount,
       numbers_json, created_at) VALUES ('o1', 'Ana', 'ana@example.com', 'paid', 100, 100, '[1]', 'x')`,
    ).run();
    db.prepare(`INSERT INTO order_numbers (number, order_id) VALUES (1, 'o1')`).run();

    runMigrations(db);

    expect(db.prepare('SELECT COUNT(*) AS c FROM orders').get()).toEqual({ c: 1 });
    expect(db.prepare('SELECT COUNT(*) AS c FROM order_numbers').get()).toEqual({ c: 1 });
    expect(columns(db, 'orders')).toEqual(expect.arrayContaining(['client_ip', 'contact_key']));
  });

  test('una base que ya tenía las columnas nuevas (versión anterior del código) no falla', () => {
    const db = new Database(':memory:');
    db.exec(ORIGINAL_SCHEMA);
    db.exec(`ALTER TABLE orders ADD COLUMN client_ip TEXT; ALTER TABLE orders ADD COLUMN contact_key TEXT;`);

    expect(() => runMigrations(db)).not.toThrow();
    expect(db.pragma('user_version', { simple: true })).toBe(latestVersion());
  });

  test('volver a correrlas no aplica nada', () => {
    const db = new Database(':memory:');
    runMigrations(db);
    expect(runMigrations(db)).toBe(0);
  });

  test('si una migración falla no queda aplicada a medias', () => {
    const db = new Database(':memory:');
    const broken = [
      ...MIGRATIONS,
      {
        version: latestVersion() + 1,
        name: 'rota',
        up: (d: Database.Database) => {
          d.exec('CREATE TABLE temporal (x INTEGER)');
          throw new Error('falla a propósito');
        },
      },
    ];

    expect(() => runMigrations(db, broken)).toThrow(/rota/);
    expect(db.pragma('user_version', { simple: true })).toBe(latestVersion());
    expect(columns(db, 'temporal')).toEqual([]);
  });
});
