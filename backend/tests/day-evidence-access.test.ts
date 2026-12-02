import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/modules/evidence/evidence.store.js', () => ({
  evidenceStore: {
    read: async () => Buffer.from('foto'),
    write: async () => undefined,
  },
}));

const { createCash } = await import('../src/modules/cuadres/cuadre.service.js');
const { getEvidence } = await import('../src/modules/evidence/evidence.service.js');
const { asDb, createMemoryDb } = await import('./support/memory-db.js');
const { admin, arqueoPayload, cajero, seedUsers } = await import('./support/day-fixtures.js');

let memory: ReturnType<typeof createMemoryDb>;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-23T20:00:00.000Z'));
  memory = createMemoryDb();
  seedUsers(memory);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('fotos de los arqueos del día', () => {
  it('el administrador ve la tirilla del cierre desde el cuadre del día', async () => {
    const db = asDb(memory);
    const day = await createCash(db, cajero, arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '14:00', cashBills: 2 }));
    await createCash(db, cajero, arqueoPayload(memory, { tramo: 'cierre', cashBills: 1 }));
    const cierre = memory.tables.cashSegment.find((row) => row.cashId === day.id && row.kind === 'cierre');
    const pos = String(cierre?.posEvidence);
    const file = await getEvidence(db, admin, pos, undefined, day.id);
    expect(file.data.toString()).toBe('foto');
  });
});
