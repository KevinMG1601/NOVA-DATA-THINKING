const API_CACHE = 'carbones-api';
const EVIDENCE_PREFIX = 'carbones-ev:';

export async function clearRuntimeCaches(): Promise<void> {
  if ('caches' in window) {
    const names = await caches.keys();
    await Promise.all(names.filter((name) => name.includes(API_CACHE) || name.includes('api-json')).map((name) => caches.delete(name)));
  }
}

export function evidenceCacheKey(userId: string, id: string): string {
  return `${EVIDENCE_PREFIX}${userId}:${id}`;
}

export { EVIDENCE_PREFIX };
