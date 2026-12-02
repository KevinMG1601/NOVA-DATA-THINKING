import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCash } from '../src/modules/cuadres/cuadre.service.js';
import { getCashDetail } from '../src/modules/cuadres/cuadre.repository.js';
import { businessMinute, isLaterBusinessTime } from '../src/shared/dates.js';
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

function segmentsOf(cashId: string) {
  return memory.tables.cashSegment
    .filter((row) => row.cashId === cashId)
    .sort((left, right) => Number(left.sequence) - Number(right.sequence));
}

describe('hora del día operativo', () => {
  it('01:00 queda después de 22:00 y antes de las 6:00', () => {
    expect(businessMinute('06:00')).toBe(0);
    expect(businessMinute('22:00')).toBeLessThan(businessMinute('01:00'));
    expect(businessMinute('01:00')).toBeLessThan(businessMinute('05:59'));
    expect(isLaterBusinessTime('22:00', '01:00')).toBe(true);
    expect(isLaterBusinessTime('15:00', '14:00')).toBe(false);
    expect(isLaterBusinessTime('15:00', '15:00')).toBe(false);
  });
});

describe('hora real y hora declarada del arqueo', () => {
  it('guarda la hora del servidor en los dos arqueos y la declarada aparte', async () => {
    const db = asDb(memory);
    const day = await createCash(db, cajero, arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '14:00', cashBills: 2 }));
    await createCash(db, cajero, arqueoPayload(memory, { tramo: 'cierre', timeLabel: '21:30', cashBills: 1 }));
    const [first, second] = segmentsOf(String(day.id));
    expect(first?.timeLabel).toBe('15:00');
    expect(first?.declaredTime).toBe('14:00');
    expect(second?.timeLabel).toBe('15:01');
    expect(second?.declaredTime).toBe('21:30');
  });

  it('el primer arqueo exige hora de cierre', async () => {
    const payload = arqueoPayload(memory, { tramo: 'arqueo', cashBills: 1 });
    delete (payload as Record<string, unknown>).time_label;
    await expect(createCash(asDb(memory), cajero, payload))
      .rejects.toMatchObject({ status: 400, message: 'Declara la hora de cierre del arqueo.' });
  });

  it('acepta un cierre a la 01:00 después de un arqueo a las 22:00', async () => {
    const db = asDb(memory);
    vi.setSystemTime(new Date('2026-11-24T03:00:00.000Z'));
    const day = await createCash(db, cajero, arqueoPayload(memory, { tramo: 'arqueo', keepClock: true, cashBills: 1 }));
    vi.setSystemTime(new Date('2026-11-24T06:00:00.000Z'));
    await createCash(db, cajero, arqueoPayload(memory, { tramo: 'cierre', keepClock: true, cashBills: 1 }));
    const [first, second] = segmentsOf(String(day.id));
    expect(first?.timeLabel).toBe('22:00');
    expect(second?.timeLabel).toBe('01:00');
  });

  it('rechaza un cierre con hora de servidor anterior al arqueo', async () => {
    const db = asDb(memory);
    await createCash(db, cajero, arqueoPayload(memory, { tramo: 'arqueo', keepClock: true, cashBills: 1 }));
    vi.setSystemTime(new Date('2026-11-23T19:00:00.000Z'));
    await expect(createCash(db, cajero, arqueoPayload(memory, { tramo: 'cierre', keepClock: true, cashBills: 1 })))
      .rejects.toMatchObject({ status: 409, message: 'El cierre debe ser posterior al arqueo anterior.' });
  });

  it('el detalle ordena los arqueos por secuencia aunque el cierre se haya creado antes', async () => {
    const db = asDb(memory);
    const day = await createCash(db, cajero, arqueoPayload(memory, { tramo: 'arqueo', cashBills: 1 }));
    await createCash(db, cajero, arqueoPayload(memory, { tramo: 'cierre', cashBills: 1 }));
    const [first, second] = segmentsOf(String(day.id));
    if (first) first.createdAt = '2026-11-23T23:00:00.000Z';
    if (second) second.createdAt = '2026-11-23T12:00:00.000Z';
    const detail = await getCashDetail(db, cajero, String(day.id));
    expect(detail.segments.map((row) => row.sequence)).toEqual([1, 2]);
  });
});
