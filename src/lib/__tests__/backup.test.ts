import Database from 'better-sqlite3';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import { backupFileName, createBackup, pruneBackups } from '../backup';
import { createDb, type Db } from '../db';
import { createOrder } from '../orders';

let dir: string;
let db: Db;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'rifa-backup-'));
  db = createDb(join(dir, 'rifa.db'));
});

afterEach(() => {
  db.close();
  rmSync(dir, { recursive: true, force: true });
});

describe('createBackup', () => {
  test('genera una copia que se abre y contiene las órdenes', async () => {
    createOrder(db, {
      buyerName: 'Ana',
      buyerContact: 'ana@example.com',
      numbers: [1, 2],
      unitPriceCents: 1000,
      startNumber: 1,
      totalNumbers: 100,
      reservationMinutes: 15,
    });

    const path = await createBackup(db, join(dir, 'backups'), new Date('2026-12-06T10:00:00Z'));

    expect(path).toMatch(/rifa-2026-12-06T10-00-00Z\.db$/);
    const copy = new Database(path, { readonly: true });
    expect(copy.prepare('SELECT COUNT(*) AS c FROM order_numbers').get()).toEqual({ c: 2 });
    copy.close();
  });
});

describe('pruneBackups', () => {
  test('conserva solo las copias más recientes', () => {
    const backups = join(dir, 'backups');
    mkdirSync(backups, { recursive: true });
    const names = Array.from({ length: 10 }, (_, i) =>
      backupFileName(new Date(Date.UTC(2026, 11, i + 1))),
    );
    for (const name of names) writeFileSync(join(backups, name), '');
    writeFileSync(join(backups, 'otra-cosa.txt'), '');

    const removed = pruneBackups(backups, 7);

    expect(removed).toBe(3);
    expect(readdirSync(backups).filter((f) => f.endsWith('.db')).sort()).toEqual(names.slice(3));
    // No toca archivos que no son copias.
    expect(existsSync(join(backups, 'otra-cosa.txt'))).toBe(true);
  });

  test('si la carpeta no existe no falla', () => {
    expect(pruneBackups(join(dir, 'no-existe'), 7)).toBe(0);
  });
});
