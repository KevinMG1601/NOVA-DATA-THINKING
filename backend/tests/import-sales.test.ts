import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCash, importSales } from '../src/modules/cuadres/cuadre.service.js';
import { CASH_REVIEWED } from '../src/shared/types.js';
import { asDb, createMemoryDb, type MemoryDb } from './support/memory-db.js';
import { admin, arqueoPayload, BRANCH, cajero, DAY, seedUsers } from './support/day-fixtures.js';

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

function csv(shift: string, sales: string) {
  return { csv: `fecha;sede;cajero_uid;jornada;ventas\n${DAY};${BRANCH};${cajero.id};${shift};${sales}` };
}

function cashRow(id: string) {
  return memory.tables.cashClosing.find((row) => row.id === id);
}

describe('importar ventas', () => {
  it('rechaza filas de un día con arqueos', async () => {
    const db = asDb(memory);
    await createCash(db, cajero, arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '14:00', cashBills: 2 }));
    await expect(importSales(db, admin, csv('Todo el día', '100000')))
      .rejects.toMatchObject({ status: 409, message: 'Fila 2: Este día tiene arqueos; carga la venta por arqueo.' });
    await expect(importSales(db, admin, csv('Mañana', '100000')))
      .rejects.toMatchObject({ status: 409 });
  });

  it('un cuadre de jornada sigue recibiendo la venta por archivo', async () => {
    const db = asDb(memory);
    const cash = await createCash(db, cajero, { ...arqueoPayload(memory, { cashBills: 2 }), shift: 'Mañana' });
    await expect(importSales(db, admin, csv('Mañana', '100000'))).resolves.toEqual({ reviewed: 1 });
    expect(cashRow(String(cash.id))).toMatchObject({ sales: 10_000_000n, status: CASH_REVIEWED });
  });

  it.each(['150,000', '150.000'])('las ventas %s se leen como 150.000 pesos', async (sales) => {
    const db = asDb(memory);
    const cash = await createCash(db, cajero, { ...arqueoPayload(memory, { cashBills: 3 }), shift: 'Mañana' });
    await importSales(db, admin, csv('Mañana', sales));
    expect(cashRow(String(cash.id))?.sales).toBe(15_000_000n);
  });

  it('rechaza ventas ambiguas sin guardar nada', async () => {
    const db = asDb(memory);
    const cash = await createCash(db, cajero, { ...arqueoPayload(memory, { cashBills: 3 }), shift: 'Mañana' });
    await expect(importSales(db, admin, csv('Mañana', '150,5'))).rejects.toMatchObject({ status: 400 });
    expect(cashRow(String(cash.id))?.sales).toBeNull();
  });
});
