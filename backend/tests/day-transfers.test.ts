import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmCash, createCash, reviewCash } from '../src/modules/cuadres/cuadre.service.js';
import { confirmPendingTransferReviews, reviewTransfer } from '../src/modules/cuadres/correction.service.js';
import { CASH_CONFIRMED, CASH_REVIEWED } from '../src/shared/types.js';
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

function segmentsOf(cashId: string) {
  return memory.tables.cashSegment
    .filter((row) => row.cashId === cashId)
    .sort((left, right) => Number(left.sequence) - Number(right.sequence));
}

/** Día con arqueo 1 (transferencia de 99.000) y cierre (transferencia de 20.000), ambos con venta. */
async function reviewedDay() {
  const db = asDb(memory);
  const day = await createCash(db, cajero, arqueoPayload(memory, { tramo: 'arqueo', timeLabel: '14:00', cashBills: 2, transfers: [99000] }));
  await createCash(db, cajero, arqueoPayload(memory, { tramo: 'cierre', cashBills: 1, transfers: [20000] }));
  const [first, second] = segmentsOf(day.id);
  await reviewCash(db, admin, day.id, { segment_id: first?.id, sales: '199000', evidence: seedPhoto(memory, admin), notes: 'ok' });
  const reviewed = await reviewCash(db, admin, day.id, { segment_id: second?.id, sales: '70000', evidence: seedPhoto(memory, admin), notes: 'ok' });
  expect(reviewed.status).toBe(CASH_REVIEWED);
  const cierreTransfer = (second?.transferEvidence as string[])[0] ?? '';
  const arqueoTransfer = (first?.transferEvidence as string[])[0] ?? '';
  return { id: day.id, arqueoTransfer, cierreTransfer };
}

describe('transferencias de cada arqueo en Tesorería', () => {
  it('Tesorería revisa una transferencia del cierre y corrige su valor en el arqueo y en el día', async () => {
    const day = await reviewedDay();
    const result = await reviewTransfer(asDb(memory), tesoreria, day.id, day.cierreTransfer, {
      status: 'Confirmada en banco',
      amount: '15000',
      comment: 'Llegó por 15.000',
    });
    const cierre = segmentsOf(day.id)[1];
    expect(cierre?.transfer).toBe(1_500_000n);
    expect(cierre?.declared).toBe(5_000_000n + 1_500_000n);
    expect(cierre?.difference).toBe(6_500_000n - 7_000_000n);
    expect(result.transfer).toBe(9_900_000 + 1_500_000);
    expect(result.transfer_reviews?.find((row) => row.evidenceId === day.cierreTransfer)?.status).toBe('Confirmada en banco');
  });

  it('una transferencia pendiente del cierre bloquea la confirmación', async () => {
    const day = await reviewedDay();
    await reviewTransfer(asDb(memory), tesoreria, day.id, day.arqueoTransfer, { status: 'Confirmada en banco' });
    await expect(confirmCash(asDb(memory), tesoreria, day.id, {}))
      .rejects.toMatchObject({ status: 409 });
  });

  it('confirmar en bloque cubre las transferencias de los dos arqueos', async () => {
    const day = await reviewedDay();
    const batch = await confirmPendingTransferReviews(asDb(memory), tesoreria, day.id, { expected: 2 });
    expect(batch.confirmed).toBe(2);
    for (const segment of segmentsOf(day.id)) {
      expect((segment.transferReviews as Array<{ status: string }>).every((row) => row.status === 'Confirmada en banco')).toBe(true);
    }
    const confirmed = await confirmCash(asDb(memory), tesoreria, day.id, {});
    expect(confirmed.status).toBe(CASH_CONFIRMED);
  });
});
