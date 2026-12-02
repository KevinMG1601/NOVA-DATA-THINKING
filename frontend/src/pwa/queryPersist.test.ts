import { afterEach, describe, expect, it, vi } from 'vitest';

const idb = vi.hoisted(() => ({
  get: vi.fn(),
  set: vi.fn(),
  del: vi.fn(),
}));

vi.mock('idb-keyval', () => idb);

const { clearPersistedQueries, restoreQueryCache } = await import('./queryPersist');

describe('caché offline con IndexedDB caído', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    idb.get.mockReset();
    idb.set.mockReset();
    idb.del.mockReset();
  });

  it('restoreQueryCache termina sin lanzar error y avisa en consola', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    idb.get.mockRejectedValue(new DOMException('Storage blocked', 'UnknownError'));

    await expect(restoreQueryCache('cajero-1')).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledOnce();
    expect(warn.mock.calls[0]?.[0]).toContain('No se pudo leer');
  });

  it('clearPersistedQueries no falla si no puede borrar la copia', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await restoreQueryCache('cajero-1');
    idb.get.mockResolvedValue(undefined);
    idb.del.mockRejectedValue(new DOMException('Quota', 'QuotaExceededError'));

    await expect(clearPersistedQueries()).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalled();
  });

  it('sin fallos de IndexedDB no escribe advertencias', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    idb.get.mockResolvedValue(undefined);

    await restoreQueryCache('cajero-2');
    expect(warn).not.toHaveBeenCalled();
  });
});
