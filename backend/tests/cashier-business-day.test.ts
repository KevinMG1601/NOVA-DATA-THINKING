import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCash, saveCashDraft } from '../src/modules/cuadres/cuadre.service.js';
import { asDb, createMemoryDb, type MemoryDb } from './support/memory-db.js';
import { arqueoPayload, cajero, seedUsers } from './support/day-fixtures.js';

let memory: MemoryDb;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-24T10:30:00.000Z'));
  memory = createMemoryDb();
  seedUsers(memory);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('fecha del cuadre del cajero', () => {
  it('antes de las 6:00 solo acepta el día operativo', async () => {
    const db = asDb(memory);
    const payload = arqueoPayload(memory, { tramo: 'arqueo', cashBills: 1 });
    await expect(createCash(db, cajero, { ...payload, date: '2026-11-24' }))
      .rejects.toMatchObject({ status: 400 });
    await expect(createCash(db, cajero, { ...payload, date: '2026-11-23' })).resolves.toMatchObject({ date: '2026-11-23' });
  });

  it('el borrador también exige el día operativo', async () => {
    const db = asDb(memory);
    await expect(saveCashDraft(db, cajero, { ...arqueoPayload(memory, { cashBills: 1 }), date: '2026-11-22' }))
      .rejects.toMatchObject({ status: 400 });
    await expect(saveCashDraft(db, cajero, { ...arqueoPayload(memory, { cashBills: 1 }), date: '2026-11-23' }))
      .resolves.toMatchObject({ date: '2026-11-23' });
  });
});
