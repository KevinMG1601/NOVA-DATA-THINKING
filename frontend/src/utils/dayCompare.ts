import { DAY_METHODS, POS_METHODS, type CategoryComparison } from '@/types';

export function cashierPosReported(
  item: { cash: number; card: number; transfer: number; expenses: number },
  options?: { transferDeductionCents?: number },
) {
  const transfer = item.transfer;
  const deduction = Math.min(transfer, Math.max(0, options?.transferDeductionCents ?? 0));
  return [
    { name: 'Efectivo', cents: item.cash + item.expenses },
    { name: 'Datáfono', cents: item.card },
    { name: 'Transferencia', cents: transfer - deduction },
  ];
}

export function methodsTotal(rows: Array<{ cents: number }>): number {
  return rows.reduce((sum, row) => sum + row.cents, 0);
}

export function treasurySumExceedsSales(categoryCents: number, salesCents: number | null | undefined): boolean {
  return salesCents != null && categoryCents > salesCents;
}

export function cashierCategoryReport(item: { cash: number; card: number; transfer: number; expenses: number }) {
  return [
    { name: 'Efectivo', cents: item.cash },
    { name: 'Datáfono', cents: item.card },
    { name: 'Transferencia', cents: item.transfer },
    { name: 'Gastos', cents: item.expenses },
  ];
}

export function treasuryGeneralReport(input: {
  sales: number | null | undefined;
  declared: number;
  differenceCents?: number;
  rejectedCents?: number;
  cashierRejectedCents?: number;
}) {
  const sales = Number(input.sales ?? 0);
  const declared = Number(input.declared ?? 0);
  const rejectedCents = Math.max(0, Number(input.rejectedCents ?? 0));
  const cashierRejectedCents = Math.max(0, Number(input.cashierRejectedCents ?? 0));
  const difference = input.differenceCents ?? declared - sales;
  return {
    sales,
    declared,
    difference,
    rejectedCents,
    generalDiscountCents: Math.max(0, -difference) + cashierRejectedCents,
  };
}

export function treasuryOutcomeCents(difference: number, discountCents: number): number {
  if (difference > 0 && discountCents > 0) return difference - discountCents;
  if (difference > 0) return difference;
  if (discountCents > 0) return -discountCents;
  return difference;
}

export function treasuryOutcomeHint(difference: number, discountCents: number): string {
  if (difference > 0 && discountCents > 0) {
    return 'Hay sobrante respecto a la venta, pero también descuento por transferencias rechazadas a cargo del cajero.';
  }
  if (difference > 0) return 'El reporte del cajero supera la venta. No hay descuento a cargo del cajero.';
  if (discountCents > 0) return 'Faltante de la diferencia más las transferencias rechazadas a cargo del cajero.';
  return 'No hay descuento a cargo del cajero.';
}

export function treasuryChargeSummary(input: {
  generalDiffCents: number;
  fakeCashierCents: number;
  fakeCompanyCents: number;
}) {
  const generalDiffCents = input.generalDiffCents;
  const generalFaltanteCents = Math.max(0, -generalDiffCents);
  const fakeCashierCents = Math.max(0, input.fakeCashierCents);
  const fakeCompanyCents = Math.max(0, input.fakeCompanyCents);
  return {
    generalDiffCents,
    generalFaltanteCents,
    fakeCashierCents,
    fakeCompanyCents,
    fakeTotalCents: fakeCashierCents + fakeCompanyCents,
    cashierCents: generalFaltanteCents + fakeCashierCents,
    companyCents: fakeCompanyCents,
  };
}

export function compareMethods(
  reported: Array<{ name: string; cents: number }>,
  treasury: Array<{ name: string; cents: number }>,
  methods: readonly string[] = DAY_METHODS,
): CategoryComparison[] {
  const reportedMap = new Map(reported.map((row) => [row.name.toLocaleLowerCase(), row]));
  const treasuryMap = new Map(treasury.map((row) => [row.name.toLocaleLowerCase(), row]));
  return methods.map((name) => {
    const reportedCents = reportedMap.get(name.toLocaleLowerCase())?.cents ?? 0;
    const treasuryCents = treasuryMap.get(name.toLocaleLowerCase())?.cents ?? 0;
    return {
      name,
      reported_cents: reportedCents,
      treasury_cents: treasuryCents,
      diff_cents: reportedCents - treasuryCents,
    };
  });
}

export { POS_METHODS };
