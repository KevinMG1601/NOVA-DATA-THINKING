import { confirmedDifferenceCents } from '@/utils/difference';

export interface CashierGapRow {
  cashier: string;
  count: number;
  faltante: number;
}

/** Cajeros con cuadres que no cuadraron, del que más veces se descuadró al que menos. */
export function cashiersByGaps(rows: Array<{ cashier: string; status?: string; difference?: number | null; discount_cents?: number | null }>): CashierGapRow[] {
  const totals = new Map<string, CashierGapRow>();
  for (const row of rows) {
    const cents = confirmedDifferenceCents(row);
    if (cents == null || cents === 0) continue;
    const current = totals.get(row.cashier) ?? { cashier: row.cashier, count: 0, faltante: 0 };
    current.count += 1;
    if (cents < 0) current.faltante += cents;
    totals.set(row.cashier, current);
  }
  return [...totals.values()].sort((left, right) => right.count - left.count || left.faltante - right.faltante);
}
