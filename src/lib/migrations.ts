import type Database from 'better-sqlite3';

export interface Migration {
  version: number;
  name: string;
  up: (db: Database.Database) => void;
}

function hasColumn(db: Database.Database, table: string, column: string): boolean {
  return (db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).some(
    (c) => c.name === column,
  );
}

/**
 * Migraciones en orden. La versión aplicada se guarda en `PRAGMA user_version`.
 * Nunca editar una migración ya publicada: agregar una nueva al final.
 * Las primeras son idempotentes porque las bases existentes se crearon antes
 * de este sistema (user_version = 0) con parte del esquema ya aplicado.
 */
export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'esquema inicial: orders y order_numbers',
    up: (db) => {
      db.exec(`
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
          paid_at          TEXT
        );
        CREATE TABLE IF NOT EXISTS order_numbers (
          number   INTEGER PRIMARY KEY,
          order_id TEXT NOT NULL REFERENCES orders(id) ON DELETE CASCADE
        );
        CREATE INDEX IF NOT EXISTS idx_orders_status ON orders(status);
        CREATE INDEX IF NOT EXISTS idx_order_numbers_order ON order_numbers(order_id);
      `);
    },
  },
  {
    version: 2,
    name: 'IP y contacto normalizado del comprador (límites anti-abuso)',
    up: (db) => {
      if (!hasColumn(db, 'orders', 'client_ip')) {
        db.exec(`ALTER TABLE orders ADD COLUMN client_ip TEXT`);
      }
      if (!hasColumn(db, 'orders', 'contact_key')) {
        db.exec(`ALTER TABLE orders ADD COLUMN contact_key TEXT`);
      }
      db.exec(`CREATE INDEX IF NOT EXISTS idx_orders_pending_client
               ON orders(status, client_ip, contact_key)`);
    },
  },
  {
    version: 3,
    name: 'configuración de la rifa (una sola fila)',
    up: (db) => {
      db.exec(`
        CREATE TABLE settings (
          id                     INTEGER PRIMARY KEY CHECK (id = 1),
          raffle_name            TEXT NOT NULL,
          raffle_description     TEXT,
          price_per_number_cents INTEGER NOT NULL CHECK (price_per_number_cents > 0),
          start_number           INTEGER NOT NULL CHECK (start_number >= 0),
          total_numbers          INTEGER NOT NULL CHECK (total_numbers >= 2),
          reservation_minutes    INTEGER NOT NULL,
          max_numbers_per_order  INTEGER NOT NULL,
          setup_completed_at     TEXT,
          published_at           TEXT,
          updated_at             TEXT NOT NULL
        );
      `);
    },
  },
  {
    version: 4,
    name: 'organizador y sesiones del panel',
    up: (db) => {
      db.exec(`
        CREATE TABLE admin_users (
          id            INTEGER PRIMARY KEY AUTOINCREMENT,
          email         TEXT NOT NULL UNIQUE,
          password_hash TEXT NOT NULL,
          created_at    TEXT NOT NULL
        );
        CREATE TABLE sessions (
          id         TEXT PRIMARY KEY,
          user_id    INTEGER REFERENCES admin_users(id) ON DELETE CASCADE,
          created_at TEXT NOT NULL,
          expires_at TEXT NOT NULL
        );
        CREATE INDEX idx_sessions_expires ON sessions(expires_at);
      `);
    },
  },
  {
    version: 5,
    name: 'cuenta de Mercado Pago conectada por OAuth (tokens cifrados)',
    up: (db) => {
      db.exec(`
        CREATE TABLE mp_accounts (
          id                INTEGER PRIMARY KEY CHECK (id = 1),
          user_id           TEXT NOT NULL,
          nickname          TEXT,
          email             TEXT,
          public_key        TEXT,
          access_token_enc  TEXT NOT NULL,
          refresh_token_enc TEXT NOT NULL,
          expires_at        TEXT NOT NULL,
          connected_at      TEXT NOT NULL,
          refreshed_at      TEXT,
          refresh_error     TEXT
        );
      `);
    },
  },
  {
    version: 6,
    name: 'origen de la cuenta de Mercado Pago (OAuth o credenciales propias)',
    up: (db) => {
      db.exec(`ALTER TABLE mp_accounts ADD COLUMN source TEXT NOT NULL DEFAULT 'oauth';`);
    },
  },
  {
    version: 7,
    name: 'fotos de la causa',
    up: (db) => {
      db.exec(`
        CREATE TABLE raffle_images (
          id         TEXT PRIMARY KEY,
          position   INTEGER NOT NULL,
          alt        TEXT NOT NULL DEFAULT '',
          width      INTEGER NOT NULL,
          height     INTEGER NOT NULL,
          created_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    version: 8,
    name: 'historia de la causa',
    up: (db) => {
      db.exec(`
        CREATE TABLE raffle_story (
          id                   INTEGER PRIMARY KEY CHECK (id = 1),
          beneficiary_name     TEXT,
          beneficiary_age      INTEGER,
          beneficiary_location TEXT,
          story                TEXT,
          highlight            TEXT,
          updated_at           TEXT NOT NULL
        );
      `);
    },
  },
  {
    version: 9,
    name: 'premio, fecha del sorteo y número ganador',
    up: (db) => {
      db.exec(`
        CREATE TABLE raffle_draw (
          id             INTEGER PRIMARY KEY CHECK (id = 1),
          prize          TEXT,
          draw_at        TEXT,
          draw_method    TEXT,
          auto_pause     INTEGER NOT NULL DEFAULT 1,
          winning_number INTEGER,
          updated_at     TEXT NOT NULL
        );
      `);
    },
  },
  {
    version: 10,
    name: 'otras formas de ayudar (medios de pago)',
    up: (db) => {
      db.exec(`
        CREATE TABLE payment_methods (
          id           TEXT PRIMARY KEY,
          position     INTEGER NOT NULL,
          region       TEXT NOT NULL,
          kind         TEXT NOT NULL,
          holder       TEXT,
          instructions TEXT,
          fields_json  TEXT NOT NULL,
          created_at   TEXT NOT NULL
        );
      `);
    },
  },
  {
    version: 11,
    name: 'reservas pagadas por transferencia',
    up: (db) => {
      db.exec(`
        ALTER TABLE orders ADD COLUMN payment_kind TEXT NOT NULL DEFAULT 'mercadopago';
        CREATE TABLE transfer_settings (
          id                INTEGER PRIMARY KEY CHECK (id = 1),
          enabled           INTEGER NOT NULL,
          reservation_hours INTEGER NOT NULL,
          receipt_whatsapp  TEXT,
          updated_at        TEXT NOT NULL
        );
      `);
    },
  },
  {
    version: 12,
    name: 'novedades de la causa',
    up: (db) => {
      db.exec(`
        CREATE TABLE raffle_updates (
          id         TEXT PRIMARY KEY,
          body       TEXT NOT NULL,
          image_id   TEXT,
          created_at TEXT NOT NULL,
          edited_at  TEXT
        );
      `);
    },
  },
  {
    version: 13,
    name: 'donaciones sin números',
    up: (db) => {
      db.exec(`
        ALTER TABLE orders ADD COLUMN kind TEXT NOT NULL DEFAULT 'numbers';
        CREATE TABLE donation_settings (
          id         INTEGER PRIMARY KEY CHECK (id = 1),
          enabled    INTEGER NOT NULL,
          updated_at TEXT NOT NULL
        );
      `);
    },
  },
  {
    version: 14,
    name: 'meta de recaudación',
    up: (db) => {
      db.exec(`
        CREATE TABLE fundraising_goal (
          id          INTEGER PRIMARY KEY CHECK (id = 1),
          goal_cents  INTEGER,
          show_amount INTEGER NOT NULL,
          updated_at  TEXT NOT NULL
        );
      `);
    },
  },
  {
    version: 15,
    name: 'ids de órdenes de la API de Orders de Mercado Pago',
    up: (db) => {
      db.exec(`ALTER TABLE orders ADD COLUMN mp_order_ids TEXT NOT NULL DEFAULT '[]'`);
    },
  },
];

export function latestVersion(migrations: Migration[] = MIGRATIONS): number {
  return migrations.at(-1)?.version ?? 0;
}

/** Aplica las migraciones pendientes, cada una en su transacción. Devuelve cuántas aplicó. */
export function runMigrations(
  db: Database.Database,
  migrations: Migration[] = MIGRATIONS,
): number {
  const current = db.pragma('user_version', { simple: true }) as number;
  const pending = migrations.filter((m) => m.version > current);
  for (const migration of pending) {
    const apply = db.transaction(() => {
      migration.up(db);
      db.pragma(`user_version = ${migration.version}`);
    });
    try {
      apply();
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      throw new Error(`Falló la migración ${migration.version} (${migration.name}): ${reason}`);
    }
  }
  return pending.length;
}
