import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCash } from '../src/modules/cuadres/cuadre.service.js';
import { recalcDay } from '../src/modules/cuadres/day-recalc.js';
import { asDb, createMemoryDb, type MemoryDb } from './support/memory-db.js';
import { arqueoPayload, cajero, seedUsers } from './support/day-fixtures.js';

let memory: MemoryDb;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-23T20:00:00.000Z'));
  memory = createMemoryDb();
  seedUsers(memory);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('recalcDay', () => {
  it('el día es la suma de sus arqueos y une las transferencias en orden', async () => {
    const db = asDb(memory);
    const first = await createCash(db, cajero, arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '14:00', cashBills: 2, card: 30000, transfers: [99000] }));
    const second = await createCash(db, cajero, arqueoPayload(memory, { tramo: 'cierre', cashBills: 1, card: 10000, transfers: [20000, 5000] }));
    expect(second.id).toBe(first.id);
    expect(second.cash).toBe(15_000_000);
    expect(second.card).toBe(4_000_000);
    expect(second.transfer).toBe(12_400_000);
    expect(second.declared).toBe(15_000_000 + 4_000_000 + 12_400_000);
    expect(second.transfer_evidence).toHaveLength(3);
    expect(second.transfer_reviews?.map((row) => row.evidenceId)).toEqual(second.transfer_evidence);
    expect(second.version).toBeGreaterThan(first.version);
  });

  it('los borradores de arqueo no suman al día', async () => {
    const db = asDb(memory);
    const first = await createCash(db, cajero, arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '14:00', cashBills: 2 }));
    memory.tables.cashSegment.push({
      ...memory.tables.cashSegment[0],
      id: 'borrador-seg',
      sequence: 2,
      cashAmount: 999900n,
      declared: 999900n,
      status: 'Borrador',
    });
    const { day, segments } = await recalcDay(db, first.id);
    expect(segments).toHaveLength(1);
    expect(day.cashAmount).toBe(10000000n);
  });

  it('las ventas del día quedan vacías mientras falte la de un arqueo', async () => {
    const db = asDb(memory);
    const first = await createCash(db, cajero, arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '14:00', cashBills: 2 }));
    await createCash(db, cajero, arqueoPayload(memory, { tramo: 'cierre', cashBills: 1 }));
    const [one, two] = memory.tables.cashSegment;
    if (!one || !two) throw new Error('faltan arqueos');
    one.sales = 9000000n;
    let result = await recalcDay(db, first.id);
    expect(result.day.sales).toBeNull();
    expect(result.day.calculatedDifference).toBeNull();
    two.sales = 6000000n;
    result = await recalcDay(db, first.id);
    expect(result.day.sales).toBe(15000000n);
    expect(result.day.calculatedDifference).toBe(0n);
    expect(result.day.difference).toBe(0n);
  });
});
