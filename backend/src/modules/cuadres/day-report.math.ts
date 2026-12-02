export interface NamedCents {
  name: string;
  cents: number;
}

export interface CategoryComparison {
  name: string;
  reported_cents: number;
  treasury_cents: number;
  diff_cents: number;
}

export interface CashierDaySummary {
  cashier: string;
  shifts: string[];
  declared_cents: number;
  sales_cents: number;
  difference_cents: number;
}

export const POS_METHODS = ['Efectivo', 'Datáfono', 'Transferencia'] as const;
export const DAY_METHODS = [...POS_METHODS, 'Gastos'] as const;
export type DayMethodName = (typeof DAY_METHODS)[number];
export type PosMethodName = (typeof POS_METHODS)[number];

export function parseSalesCategories(value: unknown): NamedCents[] {
  if (!Array.isArray(value)) return [];
  const rows: NamedCents[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const name = typeof record.name === 'string' ? record.name.trim() : '';
    const cents = typeof record.cents === 'number' ? record.cents : Number(record.cents);
    if (!name || !Number.isFinite(cents)) continue;
    rows.push({ name, cents });
  }
  return rows;
}

export function cashierMethodsFromDay(rows: Array<{ cash: number; card: number; transfer: number; expenses: number }>): NamedCents[] {
  const totals = { Efectivo: 0, Datáfono: 0, Transferencia: 0, Gastos: 0 };
  for (const row of rows) {
    totals.Efectivo += Number(row.cash || 0);
    totals.Datáfono += Number(row.card || 0);
    totals.Transferencia += Number(row.transfer || 0);
    totals.Gastos += Number(row.expenses || 0);
  }
  return DAY_METHODS.map((name) => ({ name, cents: totals[name] }));
}

export function methodsTotal(rows: NamedCents[]): number {
  return rows.reduce((sum, row) => sum + row.cents, 0);
}

export function cashierPosReported(
  row: { cash: number; card: number; transfer: number; expenses: number },
  options?: { transferDeductionCents?: number },
): NamedCents[] {
  const transfer = Number(row.transfer || 0);
  const deduction = Math.min(transfer, Math.max(0, options?.transferDeductionCents ?? 0));
  return [
    { name: 'Efectivo', cents: Number(row.cash || 0) + Number(row.expenses || 0) },
    { name: 'Datáfono', cents: Number(row.card || 0) },
    { name: 'Transferencia', cents: transfer - deduction },
  ];
}

export function categoryDiscountSplit(totalsDiff: number, companyAssumeCents: number) {
  const categoryFaltanteCents = Math.max(0, -totalsDiff);
  const companyCents = Math.max(0, companyAssumeCents);
  const cashierCents = Math.max(0, categoryFaltanteCents - companyCents);
  return { categoryFaltanteCents, cashierCents, companyCents };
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

export function posSalesFromTreasury(rows: NamedCents[]): NamedCents[] {
  const allowed = new Set(POS_METHODS.map((name) => name.toLocaleLowerCase()));
  return rows.filter((row) => allowed.has(row.name.toLocaleLowerCase()));
}

export function treasurySalesExceedSystem(treasury: NamedCents[], systemSales: number | null | undefined): boolean {
  return systemSales != null && methodsTotal(treasury) > systemSales;
}

export function compareMethods(reported: NamedCents[], treasury: NamedCents[]): CategoryComparison[] {
  const reportedMap = new Map(reported.map((row) => [row.name.toLocaleLowerCase(), row]));
  const treasuryMap = new Map(treasury.map((row) => [row.name.toLocaleLowerCase(), row]));
  return DAY_METHODS.map((name) => {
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

export function cashierSummariesFromDay(rows: Array<{
  cashier: string;
  shift: string;
  declared: number;
  sales: number | null;
  difference: number | null;
}>): CashierDaySummary[] {
  const map = new Map<string, CashierDaySummary>();
  for (const row of rows) {
    const current = map.get(row.cashier);
    const difference = Number(row.difference ?? 0);
    if (!current) {
      map.set(row.cashier, {
        cashier: row.cashier,
        shifts: [row.shift],
        declared_cents: Number(row.declared || 0),
        sales_cents: Number(row.sales || 0),
        difference_cents: difference,
      });
      continue;
    }
    current.shifts.push(row.shift);
    current.declared_cents += Number(row.declared || 0);
    current.sales_cents += Number(row.sales || 0);
    current.difference_cents += difference;
  }
  return [...map.values()];
}

export function netDifferences(values: Array<number | null | undefined>): number {
  return values.reduce((sum: number, value) => sum + (value || 0), 0);
}
