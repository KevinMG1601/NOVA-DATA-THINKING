import { dehydrate, hydrate, type DehydratedState } from '@tanstack/react-query';
import { del, get, set } from 'idb-keyval';
import { queryClient } from '@/app/queryClient';
import { APP_VERSION } from '@/config/version';

const KEY = 'carbones-query';
const MAX_AGE_MS = 12 * 60 * 60 * 1000;

let currentUserId = '';

interface PersistedCache {
  version: string;
  at: number;
  state: DehydratedState;
}

function storageKey(userId: string): string {
  return `${KEY}:${userId}`;
}

/** IndexedDB puede fallar (modo privado, cuota, bloqueo del navegador). Eso nunca debe impedir el ingreso. */
function warnStorage(action: string, error: unknown): void {
  console.warn(`No se pudo ${action} la caché offline; la app sigue sin ella.`, error);
}

export async function restoreQueryCache(userId: string): Promise<void> {
  currentUserId = userId;
  try {
    const saved = await get<PersistedCache>(storageKey(userId));
    if (!saved || saved.version !== APP_VERSION) return;
    if (Date.now() - saved.at > MAX_AGE_MS) {
      await del(storageKey(userId));
      return;
    }
    hydrate(queryClient, saved.state);
  } catch (error) {
    warnStorage('leer', error);
  }
}

function persist(): void {
  if (!currentUserId) return;
  const state = dehydrate(queryClient, {
    shouldDehydrateQuery: (query) => query.state.status === 'success',
  });
  set(storageKey(currentUserId), { version: APP_VERSION, at: Date.now(), state } satisfies PersistedCache)
    .catch((error: unknown) => warnStorage('guardar', error));
}

export function subscribeQueryPersist(): () => void {
  let timer = 0;
  const unsubscribe = queryClient.getQueryCache().subscribe(() => {
    window.clearTimeout(timer);
    timer = window.setTimeout(persist, 400);
  });
  return () => {
    window.clearTimeout(timer);
    unsubscribe();
  };
}

export async function clearPersistedQueries(): Promise<void> {
  queryClient.clear();
  try {
    if (currentUserId) await del(storageKey(currentUserId));
  } catch (error) {
    warnStorage('borrar', error);
  }
  currentUserId = '';
}
