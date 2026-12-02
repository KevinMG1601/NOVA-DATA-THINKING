import type { CashClosing, CashSegment, Prisma } from '@prisma/client';
import type { DbClient } from '../../config/database.js';
import { ensure } from '../../shared/errors.js';
import { computeDeclared } from '../../shared/money.js';
import { asStringArray } from '../../shared/serialize.js';
import { CASH_CONFIRMED, CASH_DRAFT } from '../../shared/types.js';
import { updateCashVersioned } from './cash-version.js';
import { sumSegments, type SegmentMoney } from './day-segments.js';
import { parseTransferReviews, type TransferReview } from './transfer-reviews.js';

export const DAY_MAX_SEGMENTS = 2;

export function segmentMoney(row: Pick<CashSegment, 'cashAmount' | 'card' | 'transfer' | 'expensesAmount' | 'declared' | 'sales'>): SegmentMoney {
  return {
    cash: Number(row.cashAmount),
    card: Number(row.card),
    transfer: Number(row.transfer),
    expenses: Number(row.expensesAmount),
    declared: Number(row.declared),
    sales: row.sales == null ? null : Number(row.sales),
  };
}

/** Arqueos enviados del día, en el orden en que se hicieron. Los borradores no cuentan. */
export function activeSegments(db: DbClient, cashId: string) {
  return db.cashSegment.findMany({
    where: { cashId, status: { not: CASH_DRAFT } },
    orderBy: [{ sequence: 'asc' }, { createdAt: 'asc' }],
  });
}

function unique(ids: string[]): string[] {
  return [...new Set(ids)];
}

/** Revisiones de transferencias de todos los arqueos, en orden de arqueo y sin repetir comprobante. */
export function dayTransferReviews(segments: Pick<CashSegment, 'transferReviews' | 'transferEvidence'>[]): TransferReview[] {
  const seen = new Set<string>();
  return segments
    .flatMap((row) => parseTransferReviews(row.transferReviews, row.transferEvidence))
    .filter((review) => !seen.has(review.evidenceId) && Boolean(seen.add(review.evidenceId)));
}

type MoneyChanges = Partial<Pick<SegmentMoney, 'cash' | 'card' | 'transfer' | 'expenses' | 'sales'>>;

/** Montos nuevos de un arqueo con su recaudo y su diferencia recalculados. */
export function segmentMoneyPatch(
  segment: Pick<CashSegment, 'cashAmount' | 'card' | 'transfer' | 'expensesAmount' | 'declared' | 'sales'>,
  changes: MoneyChanges,
) {
  const current = segmentMoney(segment);
  const next = {
    cash: Math.max(0, changes.cash ?? current.cash),
    card: Math.max(0, changes.card ?? current.card),
    transfer: Math.max(0, changes.transfer ?? current.transfer),
    expenses: Math.max(0, changes.expenses ?? current.expenses),
    sales: changes.sales === undefined ? current.sales : changes.sales,
  };
  const declared = computeDeclared(next.cash, next.card, next.transfer, next.expenses);
  return {
    cashAmount: BigInt(next.cash),
    card: BigInt(next.card),
    transfer: BigInt(next.transfer),
    expensesAmount: BigInt(next.expenses),
    declared: BigInt(declared),
    sales: next.sales == null ? null : BigInt(next.sales),
    difference: next.sales == null ? null : BigInt(declared - next.sales),
  };
}

export function dayTotalsPatch(
  day: Pick<CashClosing, 'status'>,
  segments: CashSegment[],
): Prisma.CashClosingUncheckedUpdateManyInput {
  const totals = sumSegments(segments.map(segmentMoney));
  const difference = totals.sales == null ? null : BigInt(totals.declared - totals.sales);
  const reviews = dayTransferReviews(segments);
  return {
    cashAmount: BigInt(totals.cash),
    card: BigInt(totals.card),
    transfer: BigInt(totals.transfer),
    expensesAmount: BigInt(totals.expenses),
    declared: BigInt(totals.declared),
    sales: totals.sales == null ? null : BigInt(totals.sales),
    calculatedDifference: difference,
    ...(day.status === CASH_CONFIRMED ? {} : { difference }),
    transferEvidence: unique(segments.flatMap((row) => asStringArray(row.transferEvidence))),
    transferReviews: reviews as unknown as Prisma.InputJsonValue,
    expenseIds: unique(segments.flatMap((row) => asStringArray(row.expenseIds))),
  };
}

/** Arqueo enviado del día al que apunta una corrección o una revisión. */
export async function findActiveSegment(db: DbClient, cashId: string, segmentId: unknown) {
  ensure(typeof segmentId === 'string' && segmentId, 'Indica el arqueo que vas a corregir.', 400, 'BAD_REQUEST');
  const segment = await db.cashSegment.findFirst({ where: { id: segmentId, cashId, status: { not: CASH_DRAFT } } });
  ensure(segment, 'Arqueo no encontrado.', 404);
  return segment;
}

/**
 * Reparte los gastos ligados al día entre sus arqueos y recalcula el recaudo de cada uno.
 * Un gasto ligado que ningún arqueo tiene (por ejemplo, agregado en una corrección) va al arqueo indicado o al último.
 */
export async function syncDayExpenses(db: DbClient, cashId: string, orphanSegmentId?: string) {
  const segments = await activeSegments(db, cashId);
  if (!segments.length) return;
  const linked = await db.expense.findMany({ where: { cashId } });
  const amounts = new Map(linked.map((row) => [row.id, Number(row.amountCents)]));
  const claimed = new Set(segments.flatMap((row) => asStringArray(row.expenseIds)));
  const orphans = linked.filter((row) => !claimed.has(row.id)).map((row) => row.id);
  const target = orphanSegmentId ?? segments[segments.length - 1]?.id;
  for (const segment of segments) {
    const previous = asStringArray(segment.expenseIds);
    const ids = [...previous.filter((id) => amounts.has(id)), ...(segment.id === target ? orphans : [])];
    const total = ids.reduce((sum, id) => sum + (amounts.get(id) ?? 0), 0);
    if (total === Number(segment.expensesAmount) && ids.join(',') === previous.join(',')) continue;
    await db.cashSegment.update({
      where: { id: segment.id },
      data: { ...segmentMoneyPatch(segment, { expenses: total }), expenseIds: ids },
    });
  }
}

/** Reescribe los totales del día con la suma de sus arqueos; sube la versión del día. */
export async function recalcDay(db: DbClient, cashId: string) {
  const day = await db.cashClosing.findUnique({ where: { id: cashId } });
  ensure(day, 'Cuadre no encontrado.', 404);
  const segments = await activeSegments(db, cashId);
  if (!segments.length) return { day, segments };
  const saved = await updateCashVersioned(db, cashId, day.version, dayTotalsPatch(day, segments));
  return { day: saved, segments };
}
