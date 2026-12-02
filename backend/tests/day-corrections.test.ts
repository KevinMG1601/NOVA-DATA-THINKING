import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  confirmCash,
  createCash,
  createExpense,
  deleteExpense,
  deleteTransferEvidence,
  reviewCash,
  updateExpense,
} from '../src/modules/cuadres/cuadre.service.js';
import {
  adminCorrectCash,
  confirmPendingTransferReviews,
  requestCorrections,
  respondToCorrection,
  reviewTransfer,
} from '../src/modules/cuadres/correction.service.js';
import { CASH_CONFIRMED, CASH_RESUBMITTED, CASH_REVIEWED } from '../src/shared/types.js';
import { asDb, createMemoryDb, type MemoryDb } from './support/memory-db.js';
import { admin, arqueoPayload, cajero, seedPhoto, seedUsers, superadmin, tesoreria } from './support/day-fixtures.js';
import { expectDayIsSum } from './support/day-assertions.js';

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

function dayRow(cashId: string) {
  const row = memory.tables.cashClosing.find((item) => item.id === cashId);
  if (!row) throw new Error('sin día');
  return row;
}

/** El día cuadra con sus arqueos y su diferencia vigente es la calculada. */
function expectConsistent(cashId: string) {
  expectDayIsSum(memory, cashId);
  const day = dayRow(cashId);
  if (day.status !== CASH_CONFIRMED) expect(day.difference).toBe(day.calculatedDifference);
}

/** Arqueo 1: 2 billetes de 50.000 y transferencia de 99.000; cierre: 1 billete y transferencia de 20.000. */
async function reviewedDay() {
  const db = asDb(memory);
  const day = await createCash(db, cajero, arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '14:00', cashBills: 2, transfers: [99000] }));
  await createCash(db, cajero, arqueoPayload(memory, { tramo: 'cierre', cashBills: 1, transfers: [20000] }));
  const [first, second] = segmentsOf(day.id);
  await reviewCash(db, admin, day.id, { segment_id: first?.id, sales: '199000', evidence: seedPhoto(memory, admin), notes: 'ok' });
  const reviewed = await reviewCash(db, admin, day.id, { segment_id: second?.id, sales: '70000', evidence: seedPhoto(memory, admin), notes: 'ok' });
  expect(reviewed.status).toBe(CASH_REVIEWED);
  return {
    id: String(day.id),
    first: String(first?.id ?? ''),
    second: String(second?.id ?? ''),
    arqueoTransfer: (first?.transferEvidence as string[])[0] ?? '',
    cierreTransfer: (second?.transferEvidence as string[])[0] ?? '',
  };
}

function askCorrection(cashId: string, fields: string[], segmentId?: string) {
  return requestCorrections(asDb(memory), tesoreria, cashId, {
    assignee_type: 'cashier',
    reason: 'Valor incorrecto',
    fields,
    explanation: 'Revisa ese valor',
    ...(segmentId ? { segment_id: segmentId } : {}),
  });
}

describe('correcciones de un cierre por día', () => {
  it('la solicitud exige indicar el arqueo y lo guarda', async () => {
    const day = await reviewedDay();
    await expect(askCorrection(day.id, ['card'])).rejects.toMatchObject({ status: 400 });
    await askCorrection(day.id, ['card'], day.second);
    expect(memory.tables.correctionRequest.map((row) => row.segmentId)).toEqual([day.second]);
  });

  it('la respuesta del cajero corrige el arqueo pedido y el día vuelve a ser la suma', async () => {
    const day = await reviewedDay();
    await askCorrection(day.id, ['card'], day.second);
    const saved = await respondToCorrection(asDb(memory), cajero, day.id, { response_comment: 'Faltó el datáfono', card: '30000' });
    const [first, second] = segmentsOf(day.id);
    expect(first?.card).toBe(0n);
    expect(second?.card).toBe(3_000_000n);
    expect(second?.declared).toBe(5_000_000n + 2_000_000n + 3_000_000n);
    expect(second?.difference).toBe(10_000_000n - 7_000_000n);
    expect(saved.status).toBe(CASH_RESUBMITTED);
    expectConsistent(day.id);
  });

  it('un gasto agregado en la corrección queda en el arqueo corregido', async () => {
    const db = asDb(memory);
    const day = await reviewedDay();
    await askCorrection(day.id, ['expenses'], day.first);
    const created = await createExpense(db, cajero, {
      cash_id: day.id,
      amount: '8000',
      reason: 'Hielo',
      merchant: 'Tienda',
      evidence: seedPhoto(memory),
    });
    await respondToCorrection(db, cajero, day.id, { response_comment: 'Agregué el hielo' });
    const [first, second] = segmentsOf(day.id);
    expect(first?.expensesAmount).toBe(800_000n);
    expect(first?.expenseIds).toEqual([created.id]);
    expect(second?.expensesAmount).toBe(0n);
    expectConsistent(day.id);

    await updateExpense(db, superadmin, created.id, { amount: '6000' });
    expect(segmentsOf(day.id)[0]?.expensesAmount).toBe(600_000n);
    expectConsistent(day.id);

    await deleteExpense(db, superadmin, created.id);
    expect(segmentsOf(day.id)[0]?.expensesAmount).toBe(0n);
    expect(segmentsOf(day.id)[0]?.expenseIds).toEqual([]);
    expectConsistent(day.id);
  });

  it('la corrección directa cambia el arqueo indicado y registra a cuál', async () => {
    const day = await reviewedDay();
    const input = { confirm: true, reason: 'Datáfono mal digitado', changes: [{ field: 'card', value: '10000' }] };
    await expect(adminCorrectCash(asDb(memory), superadmin, day.id, input)).rejects.toMatchObject({ status: 400 });
    await adminCorrectCash(asDb(memory), superadmin, day.id, { ...input, segment_id: day.first });
    expect(segmentsOf(day.id)[0]?.card).toBe(1_000_000n);
    expect(memory.tables.cashFieldCorrection.map((row) => row.segmentId)).toEqual([day.first]);
    expectConsistent(day.id);
  });

  it('borrar una foto de transferencia descuenta solo su arqueo', async () => {
    const day = await reviewedDay();
    await deleteTransferEvidence(asDb(memory), superadmin, day.id, day.cierreTransfer);
    const [first, second] = segmentsOf(day.id);
    expect(first?.transfer).toBe(9_900_000n);
    expect(second?.transfer).toBe(0n);
    expect(second?.transferEvidence).toEqual([]);
    expectConsistent(day.id);
  });

  it('revisar una transferencia con otro valor deja el día consistente', async () => {
    const day = await reviewedDay();
    await reviewTransfer(asDb(memory), tesoreria, day.id, day.arqueoTransfer, { status: 'Confirmada en banco', amount: '90000', comment: 'Llegó menos' });
    expect(segmentsOf(day.id)[0]?.transfer).toBe(9_000_000n);
    expectConsistent(day.id);
  });
});

describe('un cuadre confirmado no cambia de dinero', () => {
  async function confirmedDay() {
    const day = await reviewedDay();
    await confirmPendingTransferReviews(asDb(memory), tesoreria, day.id, { expected: 2 });
    const confirmed = await confirmCash(asDb(memory), tesoreria, day.id, {});
    expect(confirmed.status).toBe(CASH_CONFIRMED);
    return day;
  }

  it('ni el superadmin revisa transferencias, borra fotos ni corrige valores', async () => {
    const db = asDb(memory);
    const day = await confirmedDay();
    await expect(reviewTransfer(db, superadmin, day.id, day.arqueoTransfer, { status: 'Rechazada', comment: 'No llegó' }))
      .rejects.toMatchObject({ status: 409 });
    await expect(deleteTransferEvidence(db, superadmin, day.id, day.cierreTransfer)).rejects.toMatchObject({ status: 409 });
    await expect(reviewCash(db, superadmin, day.id, { segment_id: day.first, sales: '1000', override: true }))
      .rejects.toMatchObject({ status: 409 });
    await expect(adminCorrectCash(db, superadmin, day.id, {
      confirm: true,
      reason: 'x',
      segment_id: day.first,
      changes: [{ field: 'card', value: '1000' }],
    })).rejects.toMatchObject({ status: 409 });
    expectDayIsSum(memory, day.id);
  });

  it('el superadmin no borra un gasto de un cuadre confirmado', async () => {
    const db = asDb(memory);
    const day = await reviewedDay();
    await askCorrection(day.id, ['expenses'], day.first);
    const created = await createExpense(db, cajero, { cash_id: day.id, amount: '8000', reason: 'Hielo', merchant: 'Tienda', evidence: seedPhoto(memory) });
    await respondToCorrection(db, cajero, day.id, { response_comment: 'Listo' });
    await reviewTransfer(db, tesoreria, day.id, day.arqueoTransfer, { status: 'Confirmada en banco', amount: '90000', comment: 'Llegó menos' });
    await confirmPendingTransferReviews(db, tesoreria, day.id, { expected: 1 });
    await confirmCash(db, tesoreria, day.id, {});
    await expect(deleteExpense(db, superadmin, created.id)).rejects.toMatchObject({ status: 409 });
    expect(memory.tables.expense.some((row) => row.id === created.id)).toBe(true);
  });
});

describe('cuadre de jornada (legacy)', () => {
  it('una transferencia corregida por Tesorería recalcula la diferencia', async () => {
    const db = asDb(memory);
    const cash = await createCash(db, cajero, { ...arqueoPayload(memory, { cashBills: 2, transfers: [99000] }), shift: 'Mañana' });
    await reviewCash(db, admin, cash.id, { sales: '199000', evidence: seedPhoto(memory, admin), notes: 'ok' });
    const evidenceId = (dayRow(cash.id).transferEvidence as string[])[0] ?? '';
    await reviewTransfer(db, tesoreria, cash.id, evidenceId, { status: 'Confirmada en banco', amount: '90000', comment: 'Llegó menos' });
    const row = dayRow(cash.id);
    expect(row.transfer).toBe(9_000_000n);
    expect(row.declared).toBe(19_000_000n);
    expect(row.difference).toBe(-900_000n);
    expect(row.calculatedDifference).toBe(-900_000n);
  });
});
