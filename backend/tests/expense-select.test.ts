import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createCash, createExpense } from '../src/modules/cuadres/cuadre.service.js';
import { asDb, createMemoryDb, type MemoryDb } from './support/memory-db.js';
import { arqueoPayload, cajero, seedPhoto, seedUsers, superadmin, BRANCH, DAY } from './support/day-fixtures.js';

let memory: MemoryDb;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-23T20:00:00.000Z'));
  memory = createMemoryDb();
  seedUsers(memory);
});

async function gasto(amount: string) {
  return createExpense(asDb(memory), cajero, {
    branch: BRANCH, date: DAY, shift: 'Mañana', amount,
    reason: 'Gasto', merchant: 'Tienda', evidence: seedPhoto(memory),
  });
}

describe('adjuntar gastos elegidos a un arqueo', () => {
  it('sin expense_ids adjunta todos los pendientes', async () => {
    const a = await gasto('3000');
    const b = await gasto('4000');
    const day = await createCash(asDb(memory), cajero, arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '15:00', cashBills: 1 }));
    expect(memory.tables.expense.find((e) => e.id === a.id)?.cashId).toBe(day.id);
    expect(memory.tables.expense.find((e) => e.id === b.id)?.cashId).toBe(day.id);
  });

  it('con expense_ids adjunta solo los elegidos', async () => {
    const a = await gasto('3000');
    const b = await gasto('4000');
    const day = await createCash(asDb(memory), cajero, { ...arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '15:00', cashBills: 1 }), expense_ids: [a.id] });
    expect(memory.tables.expense.find((e) => e.id === a.id)?.cashId).toBe(day.id);
    expect(memory.tables.expense.find((e) => e.id === b.id)?.cashId).toBeNull(); // sigue pendiente
  });

  it('el superadmin adjunta un gasto de otro cajero y el cajero no', async () => {
    const ajeno = await gasto('5000');
    const row = memory.tables.expense.find((item) => item.id === ajeno.id);
    if (row) row.cashier = 'otro-cajero';
    const rejected = await createCash(asDb(memory), cajero, {
      ...arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '15:00', cashBills: 1 }),
      expense_ids: [ajeno.id],
    });
    expect(rejected.expense_ids).not.toContain(ajeno.id);
    expect(memory.tables.expense.find((item) => item.id === ajeno.id)?.cashId).toBeNull();

    const day = await createCash(asDb(memory), superadmin, {
      ...arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '16:00', cashBills: 1, owner: superadmin }),
      cashier: superadmin.id,
      expense_ids: [ajeno.id],
    });
    expect(day.expense_ids).toContain(ajeno.id);
    expect(memory.tables.expense.find((item) => item.id === ajeno.id)?.cashId).toBe(day.id);
  });
});
