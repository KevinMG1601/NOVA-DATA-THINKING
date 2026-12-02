export type DifferenceKind = 'sobrante' | 'faltante' | 'exacto' | 'pendiente';

import { CASH_CONFIRMED } from '@/types';
import { formatCOP } from './money';
import { cashierTransferChargeCents, rejectedTransferCents } from './transferReview';

export function classifyDifference(cents: number | null | undefined): DifferenceKind {
  if (cents == null || !Number.isFinite(cents)) return 'pendiente';
  if (cents < 0) return 'faltante';
  if (cents > 0) return 'sobrante';
  return 'exacto';
}

export function differenceTone(cents: number | null | undefined): 'positive' | 'negative' | 'neutral' {
  if (cents == null || !Number.isFinite(cents) || cents === 0) return 'neutral';
  return cents > 0 ? 'positive' : 'negative';
}

export function differenceLabel(cents: number | null | undefined): string {
  if (cents == null || !Number.isFinite(cents)) return 'Pendiente de confirmación';
  if (cents < 0) return `Faltante de ${formatCOP(-cents)}`;
  if (cents > 0) return `Sobrante de ${formatCOP(cents)}`;
  return 'Exacto: el cuadre coincide';
}

export function cashierOutcomeLabel(cents: number): string {
  if (cents < 0) return `Descuadrada por ${formatCOP(-cents)}`;
  if (cents > 0) return `Cuadrada por ${formatCOP(cents)} de más`;
  return 'Cuadrada';
}

export function sumNegativeDifferences(values: Array<number | null | undefined>): number {
  return values.reduce((sum: number, value) => sum + Math.min(value || 0, 0), 0);
}

export function collectedCents(row: {
  declared: number;
  transfer_reviews?: Array<{ status: string; amountCents?: number | null }> | null;
}): number {
  return Math.max(0, Number(row.declared || 0) - rejectedTransferCents(row.transfer_reviews || []));
}

export function confirmedDifferenceCents(row: {
  status?: string;
  difference?: number | null;
  discount_cents?: number | null;
  transfer_reviews?: Array<{ status: string; chargeTo?: string | null; amountCents?: number | null }> | null;
}): number | null {
  if (row.status === CASH_CONFIRMED) {
    const discount = Number(row.discount_cents || 0);
    if (discount > 0) return -discount;
    const rejected = cashierTransferChargeCents(row.transfer_reviews || []);
    if (rejected > 0) return -rejected;
  }
  return row.difference ?? null;
}
