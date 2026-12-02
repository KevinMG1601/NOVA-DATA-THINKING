import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCash, overrideCashState, reviewCash } from '../src/modules/cuadres/cuadre.service.js';
import { overrideAllowed } from '../src/shared/cash-status.js';
import {
  CASH_CANCELLED,
  CASH_CASHIER_CORRECTION,
  CASH_CONFIRMED,
  CASH_CREATED,
  CASH_DRAFT,
  CASH_RESUBMITTED,
  CASH_REVIEWED,
} from '../src/shared/types.js';
import { asDb, createMemoryDb, type MemoryDb } from './support/memory-db.js';
import { admin, arqueoPayload, cajero, seedPhoto, seedUsers, superadmin } from './support/day-fixtures.js';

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

function move(id: string, status: string) {
  return overrideCashState(asDb(memory), superadmin, id, { status, reason: 'Ajuste de soporte', confirm: true });
}

describe('tabla de cambios de estado manuales', () => {
  it('nadie salta a Confirmado ni sale de Confirmado, Anulado o Borrador', () => {
    for (const from of [CASH_CREATED, CASH_CASHIER_CORRECTION, CASH_RESUBMITTED, CASH_REVIEWED]) {
      expect(overrideAllowed(from, CASH_CONFIRMED)).toBe(false);
    }
    for (const from of [CASH_CONFIRMED, CASH_CANCELLED, CASH_DRAFT]) {
      expect(overrideAllowed(from, CASH_CREATED)).toBe(false);
      expect(overrideAllowed(from, CASH_REVIEWED)).toBe(false);
    }
    expect(overrideAllowed(CASH_REVIEWED, CASH_CREATED)).toBe(true);
    expect(overrideAllowed(CASH_CASHIER_CORRECTION, CASH_RESUBMITTED)).toBe(true);
  });
});

describe('cambiar el estado a mano', () => {
  it('un cuadre sin venta no pasa a Revisado', async () => {
    const cash = await createCash(asDb(memory), cajero, { ...arqueoPayload(memory, { cashBills: 2 }), shift: 'Mañana' });
    await expect(move(String(cash.id), CASH_REVIEWED)).rejects.toMatchObject({ status: 409 });
  });

  it('un día abierto no pasa a Revisado aunque su arqueo tenga venta', async () => {
    const db = asDb(memory);
    const day = await createCash(db, cajero, arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '14:00', cashBills: 2 }));
    const segment = memory.tables.cashSegment.find((row) => row.cashId === day.id);
    await reviewCash(db, admin, String(day.id), { segment_id: segment?.id, sales: '100000', evidence: seedPhoto(memory, admin), notes: 'ok' });
    await expect(move(String(day.id), CASH_REVIEWED)).rejects.toMatchObject({ status: 409 });
  });

  it('no confirma ni anula por esta vía', async () => {
    const db = asDb(memory);
    const cash = await createCash(db, cajero, { ...arqueoPayload(memory, { cashBills: 2 }), shift: 'Mañana' });
    await reviewCash(db, admin, String(cash.id), { sales: '100000', evidence: seedPhoto(memory, admin), notes: 'ok' });
    await expect(move(String(cash.id), CASH_CONFIRMED)).rejects.toMatchObject({ status: 409 });
    await expect(move(String(cash.id), CASH_CANCELLED)).rejects.toMatchObject({ status: 409 });
  });

  it('un cuadre revisado puede volver a la revisión del administrador', async () => {
    const db = asDb(memory);
    const cash = await createCash(db, cajero, { ...arqueoPayload(memory, { cashBills: 2 }), shift: 'Mañana' });
    await reviewCash(db, admin, String(cash.id), { sales: '100000', evidence: seedPhoto(memory, admin), notes: 'ok' });
    await expect(move(String(cash.id), CASH_CREATED)).resolves.toMatchObject({ status: CASH_CREATED });
    expect(memory.tables.auditLog.some((row) => row.action === 'cash.override_state')).toBe(true);
  });
});
