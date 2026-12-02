import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { DbClient } from '../../config/database.js';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';

const SAFE_ID = /^[a-f0-9]+$/i;

export function createEvidenceStore(root: string) {
  function filePath(id: string): string {
    if (!SAFE_ID.test(id)) throw new Error('Identificador de evidencia inválido.');
    return path.join(root, id);
  }

  async function write(id: string, data: Buffer): Promise<void> {
    await mkdir(root, { recursive: true });
    await writeFile(filePath(id), data);
  }

  async function read(id: string): Promise<Buffer | null> {
    try {
      return await readFile(filePath(id));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null;
      throw error;
    }
  }

  return { write, read, filePath };
}

export const evidenceStore = createEvidenceStore(env.EVIDENCE_DIR);

export async function migrateEvidenceToDisk(db: DbClient): Promise<void> {
  await mkdir(env.EVIDENCE_DIR, { recursive: true });
  const rows = await db.evidence.findMany({
    where: { data: { not: null } },
    select: { id: true, data: true },
  });
  let moved = 0;
  for (const row of rows) {
    if (!row.data) continue;
    const existing = await evidenceStore.read(row.id);
    if (!existing) await evidenceStore.write(row.id, Buffer.from(row.data));
    await db.evidence.update({ where: { id: row.id }, data: { data: null } });
    moved += 1;
  }
  if (moved) logger.info({ moved, dir: env.EVIDENCE_DIR }, 'evidence_migrated_to_disk');
}
