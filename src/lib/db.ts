import Database from 'better-sqlite3';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { getConfig } from './config';
import { runMigrations } from './migrations';

export type Db = Database.Database;

export function createDb(path: string = ':memory:'): Db {
  if (path !== ':memory:') {
    mkdirSync(dirname(resolve(path)), { recursive: true });
  }
  const db = new Database(path);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  runMigrations(db);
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
