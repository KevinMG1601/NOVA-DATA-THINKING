import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCash, deleteSegmentDraft, saveCashDraft } from '../src/modules/cuadres/cuadre.service.js';
import { recalcDay } from '../src/modules/cuadres/day-recalc.js';
import { CASH_CREATED, CASH_DRAFT } from '../src/shared/types.js';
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

function draftSegments(cashId: string) {
  return memory.tables.cashSegment.filter((row) => row.cashId === cashId && row.status === CASH_DRAFT);
}

async function openDay() {
  return createCash(asDb(memory), cajero, arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '14:00', cashBills: 2 }));
}

describe('borrador del cierre dentro del día', () => {
  it('se guarda como arqueo borrador del día, sin otra fila de cuadre', async () => {
    const day = await openDay();
    const first = await saveCashDraft(asDb(memory), cajero, arqueoPayload(memory, { cashBills: 1 }));
    expect(first.id).toBe(day.id);
    expect(memory.tables.cashClosing).toHaveLength(1);
    expect(draftSegments(day.id)).toHaveLength(1);
    await saveCashDraft(asDb(memory), cajero, { ...arqueoPayload(memory, { cashBills: 3 }), id: day.id, card: '18500' });
    const drafts = draftSegments(day.id);
    expect(drafts).toHaveLength(1);
    expect(drafts[0]?.cashAmount).toBe(15_000_000n);
    expect(drafts[0]?.card).toBe(1_850_000n);
  });

  it('guarda el datáfono del borrador', async () => {
    const saved = await saveCashDraft(asDb(memory), cajero, { ...arqueoPayload(memory, { cashBills: 1 }), card: '18500' });
    expect(saved.card).toBe(1_850_000);
    const again = await saveCashDraft(asDb(memory), cajero, { ...arqueoPayload(memory, { cashBills: 1 }), id: saved.id, card: '9000' });
    expect(again.card).toBe(900_000);
  });

  it('el borrador no suma al día ni cuenta como arqueo', async () => {
    const day = await openDay();
    await saveCashDraft(asDb(memory), cajero, arqueoPayload(memory, { cashBills: 5 }));
    const { day: totals, segments } = await recalcDay(asDb(memory), day.id);
    expect(segments).toHaveLength(1);
    expect(totals.cashAmount).toBe(10_000_000n);
  });

  it('al enviar el cierre convierte el borrador en lugar de crear otro arqueo', async () => {
    const day = await openDay();
    await saveCashDraft(asDb(memory), cajero, arqueoPayload(memory, { cashBills: 1 }));
    const draftId = draftSegments(day.id)[0]?.id;
    const closed = await createCash(asDb(memory), cajero, arqueoPayload(memory, { tramo: 'cierre', cashBills: 1, draftId: day.id }));
    const segments = memory.tables.cashSegment.filter((row) => row.cashId === day.id);
    expect(segments).toHaveLength(2);
    const cierre = segments.find((row) => row.id === draftId);
    expect(cierre?.status).toBe(CASH_CREATED);
    expect(cierre?.kind).toBe('cierre');
    expect(closed.day_closed_at).toBeTruthy();
    expect(closed.cash).toBe(15_000_000);
  });

  it('consume un borrador viejo guardado como cuadre aparte', async () => {
    const day = await openDay();
    const template = memory.tables.cashClosing[0];
    memory.tables.cashClosing.push({
      ...template,
      id: 'borrador-viejo', shift: 'Noche', status: CASH_DRAFT, closingKind: 'legacy', createdBy: cajero.id, version: 1,
    });
    await createCash(asDb(memory), cajero, arqueoPayload(memory, { tramo: 'cierre', cashBills: 1, draftId: 'borrador-viejo' }));
    expect(memory.tables.cashClosing.map((row) => row.id)).toEqual([day.id]);
  });

  it('no guarda borradores en un día cerrado', async () => {
    await openDay();
    await createCash(asDb(memory), cajero, arqueoPayload(memory, { tramo: 'cierre', cashBills: 1 }));
    await expect(saveCashDraft(asDb(memory), cajero, arqueoPayload(memory, { cashBills: 1 })))
      .rejects.toMatchObject({ status: 409, message: 'El día ya fue cerrado.' });
  });

  it('el cajero descarta el borrador del cierre', async () => {
    const day = await openDay();
    await saveCashDraft(asDb(memory), cajero, arqueoPayload(memory, { cashBills: 1 }));
    await deleteSegmentDraft(asDb(memory), cajero, day.id);
    expect(draftSegments(day.id)).toHaveLength(0);
    expect(memory.tables.cashSegment.filter((row) => row.cashId === day.id)).toHaveLength(1);
  });
});
