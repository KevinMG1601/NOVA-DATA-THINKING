import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmCash, createCash, reviewCash } from '../src/modules/cuadres/cuadre.service.js';
import { CASH_CREATED, CASH_REVIEWED } from '../src/shared/types.js';
import { asDb, createMemoryDb, type MemoryDb } from './support/memory-db.js';
import { admin, arqueoPayload, cajero, seedPhoto, seedUsers, tesoreria } from './support/day-fixtures.js';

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

async function reviewSegment(cashId: string, segmentId: string, salesPesos: number) {
  return reviewCash(asDb(memory), admin, cashId, {
    segment_id: segmentId,
    sales: String(salesPesos),
    evidence: seedPhoto(memory, admin),
    notes: 'Venta del POS',
  });
}

describe('cierre explícito del día', () => {
  it('revisar el arqueo 1 sin cierre no manda el día a Tesorería', async () => {
    const day = await createCash(asDb(memory), cajero, arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '14:00', cashBills: 2 }));
    const [first] = segmentsOf(day.id);
    const reviewed = await reviewSegment(day.id, String(first?.id), 100000);
    expect(reviewed.status).toBe(CASH_CREATED);
    expect(reviewed.version).toBe(Number(day.version) + 1);
    expect(reviewed.day_closed_at).toBeNull();
    expect(reviewed.reviewer).toBeFalsy();
    expect(reviewed.segments?.[0]?.sales).toBe(10_000_000);
  });

  it('el día pasa a Tesorería con el cierre enviado y las dos ventas', async () => {
    const db = asDb(memory);
    const day = await createCash(db, cajero, arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '14:00', cashBills: 2 }));
    const closed = await createCash(db, cajero, arqueoPayload(memory, { tramo: 'cierre', cashBills: 1 }));
    expect(closed.day_closed_at).toBeTruthy();
    const [first, second] = segmentsOf(day.id);
    expect(second?.kind).toBe('cierre');
    const partial = await reviewSegment(day.id, String(first?.id), 100000);
    expect(partial.status).toBe(CASH_CREATED);
    const done = await reviewSegment(day.id, String(second?.id), 50000);
    expect(done.status).toBe(CASH_REVIEWED);
    expect(done.sales).toBe(15_000_000);
  });

  it('se puede cerrar el día con un solo arqueo marcado como cierre', async () => {
    const db = asDb(memory);
    const day = await createCash(db, cajero, arqueoPayload(memory, { tramo: 'cierre', timeLabel: '22:00', cashBills: 2 }));
    expect(day.day_closed_at).toBeTruthy();
    const [only] = segmentsOf(day.id);
    expect(only?.kind).toBe('cierre');
    const done = await reviewSegment(day.id, String(only?.id), 100000);
    expect(done.status).toBe(CASH_REVIEWED);
  });

  it('no acepta otro arqueo en un día cerrado o revisado', async () => {
    const db = asDb(memory);
    const day = await createCash(db, cajero, arqueoPayload(memory, { tramo: 'cierre', timeLabel: '22:00', cashBills: 2 }));
    await expect(createCash(db, cajero, arqueoPayload(memory, { tramo: 'cierre', cashBills: 1 })))
      .rejects.toMatchObject({ status: 409, message: 'El día ya fue cerrado.' });
    const [only] = segmentsOf(day.id);
    await reviewSegment(day.id, String(only?.id), 100000);
    await expect(createCash(db, cajero, arqueoPayload(memory, { tramo: 'arqueo', cashBills: 1 })))
      .rejects.toMatchObject({ status: 409, message: 'El día ya fue cerrado.' });
  });

  it('el segundo arqueo tiene que ser el cierre', async () => {
    const db = asDb(memory);
    await createCash(db, cajero, arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '14:00', cashBills: 2 }));
    await expect(createCash(db, cajero, arqueoPayload(memory, { tramo: 'arqueo', cashBills: 1 })))
      .rejects.toMatchObject({ status: 409 });
  });

  it('los cierres por día exigen el arqueo al registrar la venta', async () => {
    const day = await createCash(asDb(memory), cajero, arqueoPayload(memory, { tramo: 'cierre', timeLabel: '22:00', cashBills: 2 }));
    await expect(reviewCash(asDb(memory), admin, day.id, { sales: '100000', evidence: seedPhoto(memory, admin), notes: 'x' }))
      .rejects.toMatchObject({ status: 400 });
  });
});

describe('confirmCash sin venta', () => {
  it('no confirma un cuadre sin venta del sistema', async () => {
    const legacy = await createCash(asDb(memory), cajero, arqueoPayload(memory, { cashBills: 2 }));
    const row = memory.tables.cashClosing.find((item) => item.id === legacy.id);
    if (!row) throw new Error('falta el cuadre');
    row.status = CASH_REVIEWED;
    row.reviewReturnTo = 'treasury';
    await expect(confirmCash(asDb(memory), tesoreria, legacy.id, {}))
      .rejects.toMatchObject({ status: 409 });
  });

  it('no confirma un día abierto aunque tenga venta en el arqueo 1', async () => {
    const day = await createCash(asDb(memory), cajero, arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '14:00', cashBills: 2 }));
    const [first] = segmentsOf(day.id);
    await reviewSegment(day.id, String(first?.id), 100000);
    const row = memory.tables.cashClosing.find((item) => item.id === day.id);
    if (!row) throw new Error('falta el día');
    row.status = CASH_REVIEWED;
    row.sales = 10_000_000n;
    await expect(confirmCash(asDb(memory), tesoreria, day.id, {}))
      .rejects.toMatchObject({ status: 409, message: 'El día aún no tiene el cierre de caja.' });
  });
});

describe('foto de la venta del arqueo', () => {
  it('rechaza una foto que no existe o es de otra sede', async () => {
    const day = await createCash(asDb(memory), cajero, arqueoPayload(memory, { tramo: 'cierre', timeLabel: '22:00', cashBills: 2 }));
    const [only] = segmentsOf(day.id);
    await expect(reviewCash(asDb(memory), admin, day.id, { segment_id: only?.id, sales: '100000', evidence: 'f'.repeat(32), notes: 'x' }))
      .rejects.toMatchObject({ status: 400 });
    const foreign = seedPhoto(memory, admin);
    const row = memory.tables.evidence.find((item) => item.id === foreign);
    if (row) row.branch = 'sur';
    await expect(reviewCash(asDb(memory), admin, day.id, { segment_id: only?.id, sales: '100000', evidence: foreign, notes: 'x' }))
      .rejects.toMatchObject({ status: 400 });
    expect(segmentsOf(day.id)[0]?.sales).toBeNull();
  });

  it('guarda la foto validada en el arqueo', async () => {
    const day = await createCash(asDb(memory), cajero, arqueoPayload(memory, { tramo: 'cierre', timeLabel: '22:00', cashBills: 2 }));
    const [only] = segmentsOf(day.id);
    const photo = seedPhoto(memory, admin);
    await reviewCash(asDb(memory), admin, day.id, { segment_id: only?.id, sales: '100000', evidence: photo, notes: 'x' });
    expect(segmentsOf(day.id)[0]?.salesEvidence).toBe(photo);
  });
});
