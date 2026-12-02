import { expect } from 'vitest';
import type { MemoryDb } from './memory-db.js';

const MONEY_FIELDS = ['cashAmount', 'card', 'transfer', 'expensesAmount', 'declared'] as const;

/** El día guardado es exactamente la suma de sus arqueos enviados (los borradores no cuentan). */
export function expectDayIsSum(memory: MemoryDb, dayId: string) {
  const day = memory.tables.cashClosing.find((row) => row.id === dayId);
  if (!day) throw new Error(`no existe el día ${dayId}`);
  const segments = memory.tables.cashSegment
    .filter((row) => row.cashId === dayId && row.status !== 'Borrador')
    .sort((left, right) => Number(left.sequence) - Number(right.sequence));
  expect(segments.length).toBeGreaterThan(0);
  for (const field of MONEY_FIELDS) {
    const total = segments.reduce((sum, row) => sum + BigInt(row[field] as bigint), 0n);
    expect(day[field], `día.${field}`).toBe(total);
  }
  const allSales = segments.every((row) => row.sales != null);
  const sales = allSales ? segments.reduce((sum, row) => sum + BigInt(row.sales as bigint), 0n) : null;
  expect(day.sales, 'día.sales').toBe(sales);
  expect(day.calculatedDifference, 'día.calculatedDifference').toBe(sales == null ? null : BigInt(day.declared as bigint) - sales);
  for (const segment of segments) {
    const declared = BigInt(segment.declared as bigint);
    expect(declared, `arqueo ${String(segment.sequence)} recaudo`).toBe(
      BigInt(segment.cashAmount as bigint) + BigInt(segment.card as bigint) + BigInt(segment.transfer as bigint) + BigInt(segment.expensesAmount as bigint),
    );
    expect(segment.difference, `arqueo ${String(segment.sequence)} diferencia`).toBe(
      segment.sales == null ? null : declared - BigInt(segment.sales as bigint),
    );
  }
  const transferIds = segments.flatMap((row) => (Array.isArray(row.transferEvidence) ? row.transferEvidence : []) as string[]);
  expect(day.transferEvidence, 'día.transferEvidence').toEqual(transferIds);
  const reviewIds = ((day.transferReviews ?? []) as Array<{ evidenceId: string }>).map((row) => row.evidenceId);
  expect(reviewIds, 'día.transferReviews').toEqual(transferIds);
}
