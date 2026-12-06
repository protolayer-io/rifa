import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { getConfig } from './config';

export type Db = Database.Database;

const SCHEMA = `
CREATE TABLE IF NOT EXISTS orders (
  id               TEXT PRIMARY KEY,
  buyer_name       TEXT NOT NULL,
  buyer_contact    TEXT NOT NULL,
  status           TEXT NOT NULL CHECK (status IN ('pending','paid','expired','cancelled','conflict')),
  unit_price       INTEGER NOT NULL,
  total_amount     INTEGER NOT NULL,
  numbers_json     TEXT NOT NULL,
  mp_preference_id TEXT,
  mp_payment_id    TEXT,
  created_at       TEXT NOT NULL,
  expires_at       TEXT,
  paid_at          TEXT,
  client_ip        TEXT,
  contact_key      TEXT
);

CREATE TABLE IF NOT EXISTS order_numbers (
  number   INTEGER PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
CREATE INDEX IF NOT EXISTS idx_order_numbers_order ON order_numbers(order_id);
`;

/** Columnas agregadas después de la primera versión (bases ya existentes). */
const ADDED_COLUMNS: Record<string, string> = {
  client_ip: 'TEXT',
  contact_key: 'TEXT',
};

function migrate(db: Db): void {
  const existing = new Set(
    (db.prepare(`PRAGMA table_info(orders)`).all() as { name: string }[]).map((c) => c.name),
  );
  for (const [column, type] of Object.entries(ADDED_COLUMNS)) {
    if (!existing.has(column)) db.exec(`ALTER TABLE orders ADD COLUMN ${column} ${type}`);
  }
  db.exec(`CREATE INDEX IF NOT EXISTS idx_orders_pending_client
           ON orders(status, client_ip, contact_key)`);
}

export function createDb(path: string = ':memory:'): Db {
  if (path !== ':memory:') {
    mkdirSync(dirname(resolve(path)), { recursive: true });
  }
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(SCHEMA);
  migrate(db);
  return db;
}

declare global {
  var __rifaDb: Db | undefined;
}

/** Singleton por proceso (sobrevive el hot-reload de Next en desarrollo). */
export function getDb(): Db {
  if (!globalThis.__rifaDb) {
    globalThis.__rifaDb = createDb(getConfig().databasePath);
  }
  return globalThis.__rifaDb;
}
