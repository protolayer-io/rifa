import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fail, requireAdmin } from '@/lib/api';
import { createBackup } from '@/lib/backup';
import { getDb } from '@/lib/db';

export const dynamic = 'force-dynamic';

/** Descarga una copia consistente de la base (SQLite) para guardarla aparte. */
export async function GET(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;

  const dir = await mkdtemp(join(tmpdir(), 'rifa-backup-'));
  try {
    const path = await createBackup(getDb(), dir);
    const data = await readFile(path);
    const fileName = path.split('/').at(-1);
    return new Response(data, {
      headers: {
        'Content-Type': 'application/vnd.sqlite3',
        'Content-Disposition': `attachment; filename="${fileName}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (error) {
    console.error('GET /api/admin/backup', error);
    return fail('No se pudo generar la copia de seguridad', 500);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
