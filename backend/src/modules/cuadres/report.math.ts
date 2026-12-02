import { TRANSFER_REJECTED } from '../../shared/types.js';
import { cashierTransferChargeCents, companyTransferAssumeCents, type TransferReview } from './transfer-reviews.js';

export interface ReportClosing {
  id: string;
  branch: string;
  date: string;
  shift: string;
  cashier: string;
  cash: number;
  card: number;
  transfer: number;
  expenses: number;
  sales: number | null;
  declared: number;
  treasurySales: Array<{ name: string; cents: number }>;
  difference: number | null;
  calculatedDifference: number | null;
  discountCents: number | null;
  adminCorrectionCount: number;
  transferReviews: TransferReview[];
  shots: Array<{ label: string; id: string }>;
}

export interface SalesBranchRow {
  branch: string;
  sales: number;
  cash: number;
  card: number;
  transfer: number;
  expenses: number;
  cashierTotal: number;
  difference: number;
  closings: number;
}

/** Transferencia que cuenta: el total del cajero menos lo rechazado. $1.000.000 con $100.000 rechazados quedan en $900.000. */
export function confirmedTransferCents(row: Pick<ReportClosing, 'transfer' | 'transferReviews'>): number {
  const rejected = row.transferReviews
    .filter((item) => item.status === TRANSFER_REJECTED)
    .reduce((sum, item) => sum + (item.amountCents || item.declaredCents || 0), 0);
  return Math.max(0, row.transfer - rejected);
}

/** Recaudo que entra a la diferencia: efectivo, datáfono, transferencia confirmada y gastos. Duplicadas y rechazadas quedan fuera. */
export function closingDifference(row: Pick<ReportClosing, 'cash' | 'card' | 'transfer' | 'expenses' | 'sales' | 'transferReviews'>): number {
  return row.cash + row.card + confirmedTransferCents(row) + row.expenses - (row.sales || 0);
}

export function salesBranchRows(rows: ReportClosing[], branches: string[]): SalesBranchRow[] {
  return branches.map((branch) => {
    const own = rows.filter((row) => row.branch === branch);
    const sales = own.reduce((sum, row) => sum + (row.sales || 0), 0);
    const cash = own.reduce((sum, row) => sum + row.cash, 0);
    const card = own.reduce((sum, row) => sum + row.card, 0);
    const transfer = own.reduce((sum, row) => sum + confirmedTransferCents(row), 0);
    const expenses = own.reduce((sum, row) => sum + row.expenses, 0);
    const cashierTotal = cash + card + transfer + expenses;
    return {
      branch,
      sales,
      cash,
      card,
      transfer,
      expenses,
      cashierTotal,
      difference: own.reduce((sum, row) => sum + closingDifference(row), 0),
      closings: own.length,
    };
  });
}

export function sumSalesRows(rows: SalesBranchRow[]): Omit<SalesBranchRow, 'branch' | 'closings'> & { closings: number } {
  const totals = rows.reduce((sum, row) => ({
    sales: sum.sales + row.sales,
    cash: sum.cash + row.cash,
    card: sum.card + row.card,
    transfer: sum.transfer + row.transfer,
    expenses: sum.expenses + row.expenses,
    cashierTotal: sum.cashierTotal + row.cashierTotal,
    difference: sum.difference + row.difference,
    closings: sum.closings + row.closings,
  }), { sales: 0, cash: 0, card: 0, transfer: 0, expenses: 0, cashierTotal: 0, difference: 0, closings: 0 });
  return totals;
}

export function cashierChargeCents(row: Pick<ReportClosing, 'discountCents' | 'transferReviews'>): number {
  if (row.discountCents != null) return row.discountCents;
  return cashierTransferChargeCents(row.transferReviews);
}

export function companyChargeCents(row: Pick<ReportClosing, 'transferReviews'>): number {
  return companyTransferAssumeCents(row.transferReviews);
}
