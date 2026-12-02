import { del, get, keys, set } from 'idb-keyval';
import { EVIDENCE_PREFIX, evidenceCacheKey } from '@/pwa/runtimeCache';

export interface CachedEvidence {
  blob: Blob;
  mime: string;
  filename: string;
}

interface StoredEvidence {
  buffer: ArrayBuffer;
  mime: string;
  filename: string;
}

let currentUserId = '';

export function setEvidenceCacheUser(userId: string): void {
  currentUserId = userId;
}

export async function readEvidenceCache(id: string): Promise<CachedEvidence | null> {
  if (!currentUserId) return null;
  const stored = await get<StoredEvidence>(evidenceCacheKey(currentUserId, id));
  if (!stored) return null;
  return { blob: new Blob([stored.buffer], { type: stored.mime }), mime: stored.mime, filename: stored.filename };
}

export async function writeEvidenceCache(id: string, file: CachedEvidence): Promise<void> {
  if (!currentUserId) return;
  await set(evidenceCacheKey(currentUserId, id), {
    buffer: await file.blob.arrayBuffer(),
    mime: file.mime,
    filename: file.filename,
  } satisfies StoredEvidence);
}

export async function clearEvidenceCache(): Promise<void> {
  const all = await keys();
  await Promise.all(all.filter((key) => String(key).startsWith(EVIDENCE_PREFIX)).map((key) => del(key)));
  currentUserId = '';
}
