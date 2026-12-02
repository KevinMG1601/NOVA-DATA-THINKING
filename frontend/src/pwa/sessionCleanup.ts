import { clearEvidenceCache } from '@/pwa/evidenceCache';
import { clearPersistedQueries } from '@/pwa/queryPersist';
import { clearRuntimeCaches } from '@/pwa/runtimeCache';

export async function clearOfflineSession(): Promise<void> {
  await Promise.all([clearPersistedQueries(), clearEvidenceCache(), clearRuntimeCaches()]);
}
