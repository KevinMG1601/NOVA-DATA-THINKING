import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createCash, reviewCash } from '../src/modules/cuadres/cuadre.service.js';
import { requestCorrections, resolveCorrection } from '../src/modules/cuadres/correction.service.js';
import {
  CASH_ADMIN_CORRECTION,
  CASH_CASHIER_CORRECTION,
  CASH_CORRECTIONS_PENDING,
  CASH_REVIEWED,
  type AuthUser,
} from '../src/shared/types.js';
import { asDb, createMemoryDb, type MemoryDb } from './support/memory-db.js';
import { admin, arqueoPayload, cajero, seedPhoto, seedUsers, superadmin, tesoreria } from './support/day-fixtures.js';

let memory: MemoryDb;

const otraTesoreria: AuthUser = { ...tesoreria, id: 'teso-2', name: 'Tesorería Dos', email: 'teso2@nova.test' };

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-11-23T20:00:00.000Z'));
  memory = createMemoryDb();
  seedUsers(memory);
});

afterEach(() => {
  vi.useRealTimers();
});

async function cashInTreasury() {
  const db = asDb(memory);
  const cash = await createCash(db, cajero, { ...arqueoPayload(memory, { cashBills: 2 }), shift: 'Mañana' });
  await reviewCash(db, admin, String(cash.id), { sales: '100000', evidence: seedPhoto(memory, admin), notes: 'ok' });
  return String(cash.id);
}

async function ask(cashId: string, fields: string[]) {
  const result = await requestCorrections(asDb(memory), tesoreria, cashId, {
    reason: 'Valor incorrecto',
    fields,
    explanation: 'Revisa ese valor',
  });
  return result.requests;
}

function statusOf(id: string) {
  return memory.tables.cashClosing.find((row) => row.id === id)?.status;
}

describe('resolver una solicitud de corrección', () => {
  it('solo quien la pidió o el superadmin la resuelven', async () => {
    const id = await cashInTreasury();
    const [request] = await ask(id, ['card']);
    const requestId = String(request?.id);
    await expect(resolveCorrection(asDb(memory), admin, id, requestId)).rejects.toMatchObject({ status: 403 });
    await expect(resolveCorrection(asDb(memory), otraTesoreria, id, requestId)).rejects.toMatchObject({ status: 403 });
    await expect(resolveCorrection(asDb(memory), superadmin, id, requestId)).resolves.toMatchObject({ status: 'Resuelta' });
  });

  it('sin solicitudes abiertas el cuadre vuelve a la cola de Tesorería', async () => {
    const id = await cashInTreasury();
    const [request] = await ask(id, ['card']);
    expect(statusOf(id)).toBe(CASH_CASHIER_CORRECTION);
    await resolveCorrection(asDb(memory), tesoreria, id, String(request?.id));
    expect(statusOf(id)).toBe(CASH_REVIEWED);
  });

  it('si queda una solicitud abierta, el estado refleja la que falta', async () => {
    const id = await cashInTreasury();
    const requests = await ask(id, ['card', 'sales']);
    expect(statusOf(id)).toBe(CASH_CORRECTIONS_PENDING);
    const cashierRequest = requests.find((row) => row.assignee_type === 'cashier');
    await resolveCorrection(asDb(memory), tesoreria, id, String(cashierRequest?.id));
    expect(statusOf(id)).toBe(CASH_ADMIN_CORRECTION);
  });
});
