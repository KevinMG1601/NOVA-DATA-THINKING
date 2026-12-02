import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../src/config/env.js', () => ({
  env: {
    demo: true,
    production: false,
    corsOrigins: [],
    LOG_LEVEL: 'silent',
    EVIDENCE_DIR: 'data/evidence',
  },
}));

const { confirmCash, createCash, createExpense, reviewCash, saveCashDraft } = await import('../../src/modules/cuadres/cuadre.service.js');
const { reviewTransfer } = await import('../../src/modules/cuadres/correction.service.js');
const { CASH_CONFIRMED, CASH_CREATED, CASH_REVIEWED } = await import('../../src/shared/types.js');
const { asDb, createMemoryDb } = await import('../support/memory-db.js');
const { admin, arqueoPayload, BRANCH, cajero, DAY, seedPhoto, seedUsers, tesoreria } = await import('../support/day-fixtures.js');
const { expectDayIsSum } = await import('../support/day-assertions.js');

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

function segmentsOf(cashId: string) {
  return memory.tables.cashSegment
    .filter((row) => row.cashId === cashId && row.status !== 'Borrador')
    .sort((left, right) => Number(left.sequence) - Number(right.sequence));
}

function expense(shift: string, amount: string) {
  return { branch: BRANCH, date: DAY, shift, amount, reason: 'Insumos', merchant: 'Tienda', evidence: seedPhoto(memory) };
}

describe('Integración: día completo con arqueo y cierre', () => {
  it('arqueo 1 → cierre → venta de cada arqueo → transferencias → confirmación', async () => {
    const db = asDb(memory);

    await createExpense(db, cajero, expense('Mañana', '5000'));
    const day = await createCash(db, cajero, arqueoPayload(memory, {
      tramo: 'arqueo', timeLabel: '14:00', cashBills: 2, card: 30000, transfers: [99000],
    }));
    expect(day.status).toBe(CASH_CREATED);
    expect(day.day_closed_at).toBeNull();
    expectDayIsSum(memory, day.id);

    await createExpense(db, cajero, expense('Noche', '7000'));
    await saveCashDraft(db, cajero, arqueoPayload(memory, { cashBills: 1 }));
    expectDayIsSum(memory, day.id);

    const closed = await createCash(db, cajero, arqueoPayload(memory, {
      tramo: 'cierre', cashBills: 1, card: 10000, transfers: [20000], draftId: day.id,
    }));
    expect(closed.id).toBe(day.id);
    expect(closed.day_closed_at).toBeTruthy();
    expectDayIsSum(memory, day.id);
    const [arqueo, cierre] = segmentsOf(day.id);
    expect(arqueo?.declared).toBe(23_400_000n);
    expect(cierre?.declared).toBe(8_700_000n);
    expect(cierre?.kind).toBe('cierre');

    const partial = await reviewCash(db, admin, day.id, {
      segment_id: arqueo?.id, sales: '240000', evidence: seedPhoto(memory, admin), notes: 'POS arqueo 1',
    });
    expect(partial.status).toBe(CASH_CREATED);
    expectDayIsSum(memory, day.id);

    const reviewed = await reviewCash(db, admin, day.id, {
      segment_id: cierre?.id, sales: '85000', evidence: seedPhoto(memory, admin), notes: 'POS cierre',
    });
    expect(reviewed.status).toBe(CASH_REVIEWED);
    expect(reviewed.sales).toBe(32_500_000);
    expect(reviewed.declared).toBe(32_100_000);
    expectDayIsSum(memory, day.id);

    const arqueoTransfer = (arqueo?.transferEvidence as string[])[0] ?? '';
    const cierreTransfer = (cierre?.transferEvidence as string[])[0] ?? '';
    await reviewTransfer(db, tesoreria, day.id, arqueoTransfer, { status: 'Confirmada en banco' });
    await expect(confirmCash(db, tesoreria, day.id, {})).rejects.toMatchObject({ status: 409 });
    await reviewTransfer(db, tesoreria, day.id, cierreTransfer, {
      status: 'Rechazada', amount: '20000', charge_to: 'cashier', comment: 'No llegó al banco',
    });
    expectDayIsSum(memory, day.id);

    const confirmed = await confirmCash(db, tesoreria, day.id, { notes: 'Día conciliado' });
    expect(confirmed.status).toBe(CASH_CONFIRMED);
    expect(confirmed.difference).toBe(-400_000);
    expect(confirmed.discount_cents).toBe(400_000 + 2_000_000);
    expectDayIsSum(memory, day.id);

    const actions = memory.tables.auditLog.map((row) => row.action);
    expect(actions).toEqual(expect.arrayContaining([
      'expense.create', 'cash.create', 'cash.segment.draft', 'cash.segment.add',
      'cash.review', 'cash.transfer.review', 'cash.confirm',
    ]));
    expect(actions.filter((action) => action === 'cash.review')).toHaveLength(2);
    expect(actions.filter((action) => action === 'cash.transfer.review')).toHaveLength(2);
    expect(memory.tables.expense.every((row) => row.cashId === day.id)).toBe(true);
  });
});
