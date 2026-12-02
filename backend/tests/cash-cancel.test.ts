import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cancelCash, createCash, deleteCashDraft } from '../src/modules/cuadres/cuadre.service.js';
import { CASH_CANCELLED, CASH_CONFIRMED } from '../src/shared/types.js';
import { asDb, createMemoryDb, type MemoryDb } from './support/memory-db.js';
import { admin, arqueoPayload, BRANCH, cajero, DAY, seedUsers, superadmin } from './support/day-fixtures.js';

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

function rowOf(id: string) {
  const row = memory.tables.cashClosing.find((item) => item.id === id);
  if (!row) throw new Error('falta el cuadre');
  return row;
}

async function sentDayWithHistory() {
  const db = asDb(memory);
  memory.tables.expense.push({
    id: 'gasto-1', branch: BRANCH, cashier: cajero.id, date: DAY, shift: 'Mañana',
    amountCents: 500000n, reason: 'Hielo', merchant: 'Tienda', evidence: '', cashId: null, createdAt: '2026-11-23T15:00:00.000Z',
  });
  const day = await createCash(db, cajero, arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '14:00', cashBills: 2 }));
  memory.tables.correctionRequest.push({ id: 'sol-1', cashId: day.id, status: 'Resuelta', fields: [], previousValues: {} });
  memory.tables.cashFieldCorrection.push({ id: 'corr-1', cashId: day.id, field: 'cash' });
  return day;
}

describe('borrar solo borradores', () => {
  it('un cuadre enviado no se borra', async () => {
    const day = await sentDayWithHistory();
    await expect(deleteCashDraft(asDb(memory), superadmin, day.id))
      .rejects.toMatchObject({ status: 409, message: 'Los cuadres enviados se anulan, no se borran.' });
  });

  it('un cuadre confirmado no se borra', async () => {
    const day = await sentDayWithHistory();
    rowOf(day.id).status = CASH_CONFIRMED;
    await expect(deleteCashDraft(asDb(memory), superadmin, day.id)).rejects.toMatchObject({ status: 409 });
    expect(memory.tables.cashClosing).toHaveLength(1);
  });

  it('el cajero borra su propio borrador', async () => {
    memory.tables.cashClosing.push({
      ...memory.tables.cashClosing[0],
      id: 'borrador-1', branch: BRANCH, date: DAY, shift: 'Mañana', cashier: cajero.id, status: 'Borrador',
      createdBy: cajero.id, version: 1, cashAmount: 0n, card: 0n, transfer: 0n, expensesAmount: 0n, declared: 0n, opening: 0n,
    });
    await expect(deleteCashDraft(asDb(memory), cajero, 'borrador-1')).resolves.toEqual({ ok: true });
    expect(memory.tables.cashClosing.find((row) => row.id === 'borrador-1')).toBeUndefined();
  });
});

describe('anular un cuadre enviado', () => {
  it('anula sin borrar el historial y libera los gastos', async () => {
    const day = await sentDayWithHistory();
    expect(memory.tables.expense[0]?.cashId).toBe(day.id);
    const cancelled = await cancelCash(asDb(memory), superadmin, day.id, { reason: 'Cajero equivocó la sede' });
    expect(cancelled.status).toBe(CASH_CANCELLED);
    const row = rowOf(day.id);
    expect(row.cancelledBy).toBe(superadmin.id);
    expect(row.cancelledAt).toBeTruthy();
    expect(memory.tables.cashSegment.filter((item) => item.cashId === day.id)).toHaveLength(1);
    expect(memory.tables.correctionRequest).toHaveLength(1);
    expect(memory.tables.cashFieldCorrection).toHaveLength(1);
    expect(memory.tables.expense[0]?.cashId).toBeNull();
    const audit = memory.tables.auditLog.find((item) => item.action === 'cash.cancel');
    expect(audit?.reason).toBe('Cajero equivocó la sede');
  });

  it('exige motivo', async () => {
    const day = await sentDayWithHistory();
    await expect(cancelCash(asDb(memory), superadmin, day.id, { reason: '  ' })).rejects.toMatchObject({ status: 400 });
  });

  it('un confirmado primero se revierte', async () => {
    const day = await sentDayWithHistory();
    rowOf(day.id).status = CASH_CONFIRMED;
    await expect(cancelCash(asDb(memory), superadmin, day.id, { reason: 'x' }))
      .rejects.toMatchObject({ status: 409, message: 'Un cuadre confirmado no se anula. Primero revierte la confirmación.' });
  });

  it('solo el superadmin anula', async () => {
    const day = await sentDayWithHistory();
    await expect(cancelCash(asDb(memory), admin, day.id, { reason: 'x' })).rejects.toMatchObject({ status: 403 });
  });
});
