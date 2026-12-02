import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCash, createExpense } from '../src/modules/cuadres/cuadre.service.js';
import { asDb, createMemoryDb, type MemoryDb } from './support/memory-db.js';
import { arqueoPayload, BRANCH, cajero, DAY, seedPhoto, seedUsers } from './support/day-fixtures.js';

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

function expense(shift: string, amount: string) {
  return { branch: BRANCH, date: DAY, shift, amount, reason: 'Hielo', merchant: 'Tienda', evidence: seedPhoto(memory) };
}

describe('gastos del cierre', () => {
  it('con el día abierto se registran gastos de cualquier jornada y el cierre los toma', async () => {
    const db = asDb(memory);
    const day = await createCash(db, cajero, { ...arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '14:00', cashBills: 2 }), shift: 'Todo el día' });
    await createExpense(db, cajero, expense('Mañana', '5000'));
    await createExpense(db, cajero, expense('Noche', '7000'));
    const closed = await createCash(db, cajero, { ...arqueoPayload(memory, { tramo: 'cierre', cashBills: 1 }), shift: 'Mañana' });
    expect(memory.tables.expense.every((row) => row.cashId === day.id)).toBe(true);
    expect(closed.expenses).toBe(1_200_000);
    expect(closed.declared).toBe(15_000_000 + 1_200_000);
  });

  it('con el día cerrado ya no se registran gastos', async () => {
    const db = asDb(memory);
    await createCash(db, cajero, arqueoPayload(memory, { tramo: 'cierre', timeLabel: '22:00', cashBills: 2 }));
    await expect(createExpense(db, cajero, expense('Noche', '5000'))).rejects.toMatchObject({ status: 409 });
  });

  it('el cierre no toma gastos de otro cajero ni de otro día', async () => {
    const db = asDb(memory);
    await createCash(db, cajero, { ...arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '14:00', cashBills: 1 }), shift: 'Todo el día' });
    const own = await createExpense(db, cajero, expense('Mañana', '4000'));
    memory.tables.expense.push({
      ...memory.tables.expense.find((row) => row.id === own.id),
      id: 'gasto-ajeno',
      cashier: 'otro',
      amountCents: 9_000_000n,
    });
    memory.tables.expense.push({
      ...memory.tables.expense.find((row) => row.id === own.id),
      id: 'gasto-ayer',
      date: '2026-11-22',
      amountCents: 8_000_000n,
    });
    const closed = await createCash(db, cajero, { ...arqueoPayload(memory, { tramo: 'cierre', cashBills: 1 }), shift: 'Noche' });
    expect(closed.expenses).toBe(400_000);
    expect(memory.tables.expense.find((row) => row.id === 'gasto-ajeno')?.cashId).toBeNull();
    expect(memory.tables.expense.find((row) => row.id === 'gasto-ayer')?.cashId).toBeNull();
  });

  it('los cuadres legacy siguen bloqueando por jornada', async () => {
    const db = asDb(memory);
    await createCash(db, cajero, { ...arqueoPayload(memory, { cashBills: 2 }), shift: 'Mañana' });
    await expect(createExpense(db, cajero, expense('Mañana', '5000'))).rejects.toMatchObject({ status: 409 });
    await expect(createExpense(db, cajero, expense('Noche', '5000'))).resolves.toMatchObject({ shift: 'Noche' });
  });
});
