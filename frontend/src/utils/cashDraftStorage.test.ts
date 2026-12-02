import { afterEach, describe, expect, it } from 'vitest';
import { clearLocalDraft, readLocalDraft, writeLocalDraft } from './cashDraftStorage';

const memory = new Map<string, string>();

const mockStorage = {
  getItem: (key: string) => memory.get(key) ?? null,
  setItem: (key: string, value: string) => { memory.set(key, value); },
  removeItem: (key: string) => { memory.delete(key); },
};

describe('borrador de cuadre', () => {
  afterEach(() => memory.clear());

  it('conserva datos al avanzar, recargar y no duplica la clave', () => {
    const storage = globalThis as unknown as { localStorage?: typeof mockStorage };
    storage.localStorage = mockStorage;
    writeLocalDraft('u1', {
      id: 'draft-1',
      branch: 'norte',
      date: '2026-09-19',
      shift: 'Mañana',
      card: '12000',
      transfer: '0',
      notes: 'paso 2',
      denoms: { '100000': 2 },
      evidence: ['a'],
      transfers: [],
      posEvidence: [],
      step: 2,
    });
    writeLocalDraft('u1', {
      id: 'draft-1',
      branch: 'norte',
      date: '2026-09-19',
      shift: 'Mañana',
      card: '15000',
      transfer: '0',
      notes: 'paso 2',
      denoms: { '100000': 2 },
      evidence: ['a'],
      transfers: [],
      posEvidence: [],
      step: 3,
    });
    expect([...memory.keys()]).toEqual(['carbones-cash-draft:u1']);
    const restored = readLocalDraft('u1');
    expect(restored?.card).toBe('15000');
    expect(restored?.step).toBe(3);
    expect(restored?.evidence).toEqual(['a']);
    clearLocalDraft('u1');
    expect(readLocalDraft('u1')).toBeNull();
  });

  it('aísla el borrador de cada usuario', () => {
    const storage = globalThis as unknown as { localStorage?: typeof mockStorage };
    storage.localStorage = mockStorage;
    writeLocalDraft('u1', {
      branch: 'norte', date: '2026-09-19', shift: 'Mañana', card: '1', transfer: '0',
      notes: '', denoms: {}, evidence: [], transfers: [], posEvidence: [], step: 1,
    });
    writeLocalDraft('u2', {
      branch: 'sur', date: '2026-09-19', shift: 'Noche', card: '2', transfer: '0',
      notes: '', denoms: {}, evidence: [], transfers: [], posEvidence: [], step: 0,
    });
    clearLocalDraft('u1');
    expect(readLocalDraft('u1')).toBeNull();
    expect(readLocalDraft('u2')?.branch).toBe('sur');
  });

  it('devuelve null si el JSON está dañado y no lanza si el storage rechaza la escritura', () => {
    const storage = globalThis as unknown as { localStorage?: Storage };
    storage.localStorage = {
      getItem: () => '{',
      setItem: () => { throw new Error('quota'); },
      removeItem: () => undefined,
    } as unknown as Storage;
    expect(readLocalDraft('u1')).toBeNull();
    expect(() => writeLocalDraft('u1', {
      branch: 'norte', date: '2026-09-19', shift: 'Mañana', card: '1', transfer: '0',
      notes: '', denoms: {}, evidence: [], transfers: [], posEvidence: [], step: 1,
    })).not.toThrow();
  });
});
