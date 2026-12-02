import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmCash, createCash, reviewCash } from '../src/modules/cuadres/cuadre.service.js';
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

async function reviewedCash() {
  const db = asDb(memory);
  const cash = await createCash(db, cajero, { ...arqueoPayload(memory, { cashBills: 2 }), shift: 'Mañana' });
  await reviewCash(db, admin, String(cash.id), { sales: '100000', evidence: seedPhoto(memory, admin), notes: 'ok' });
  return String(cash.id);
}

describe('Tesorería corrige la diferencia al confirmar', () => {
  it('el descuento al cajero sale de la diferencia real', async () => {
    const id = await reviewedCash();
    const confirmed = await confirmCash(asDb(memory), tesoreria, id, {
      difference_action: 'correct',
      real_difference: '-5000',
      correction_reason: 'Faltó un billete en el conteo',
      notes: '',
    });
    const row = memory.tables.cashClosing.find((item) => item.id === id);
    expect(row?.calculatedDifference).toBe(0n);
    expect(row?.difference).toBe(-500_000n);
    expect(row?.discountCents).toBe(500_000n);
    expect(confirmed.discount_cents).toBe(500_000);
  });

  it('una diferencia real a favor no descuenta al cajero', async () => {
    const id = await reviewedCash();
    await confirmCash(asDb(memory), tesoreria, id, {
      difference_action: 'correct',
      real_difference: '3000',
      correction_reason: 'Sobró en la caja',
      notes: '',
    });
    expect(memory.tables.cashClosing.find((item) => item.id === id)?.discountCents).toBe(0n);
  });
});
