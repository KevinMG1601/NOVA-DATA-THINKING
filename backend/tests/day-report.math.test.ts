import { describe, expect, it } from 'vitest';
import {
  cashierMethodsFromDay,
  cashierPosReported,
  cashierSummariesFromDay,
  categoryDiscountSplit,
  treasuryChargeSummary,
  compareMethods,
  netDifferences,
  posSalesFromTreasury,
  treasurySalesExceedSystem,
} from '../src/modules/cuadres/day-report.math.js';

describe('cashierMethodsFromDay', () => {
  it('suma efectivo, datáfono, transferencia y gastos de los cajeros', () => {
    expect(cashierMethodsFromDay([
      { cash: 1000, card: 400, transfer: 200, expenses: 50 },
      { cash: 500, card: 100, transfer: 0, expenses: 25 },
    ])).toEqual([
      { name: 'Efectivo', cents: 1500 },
      { name: 'Datáfono', cents: 500 },
      { name: 'Transferencia', cents: 200 },
      { name: 'Gastos', cents: 75 },
    ]);
  });
});

describe('compareMethods', () => {
  it('si la pantalla es mayor que lo reportado queda negativo; si es menor, positivo', () => {
    const reported = [
      { name: 'Efectivo', cents: 1000 },
      { name: 'Datáfono', cents: 400 },
      { name: 'Transferencia', cents: 200 },
      { name: 'Gastos', cents: 50 },
    ];
    const treasury = [
      { name: 'Efectivo', cents: 900 },
      { name: 'Datáfono', cents: 400 },
      { name: 'Transferencia', cents: 250 },
      { name: 'Gastos', cents: 50 },
    ];
    expect(compareMethods(reported, treasury)).toEqual([
      expect.objectContaining({ name: 'Efectivo', reported_cents: 1000, treasury_cents: 900, diff_cents: 100 }),
      expect.objectContaining({ name: 'Datáfono', diff_cents: 0 }),
      expect.objectContaining({ name: 'Transferencia', diff_cents: -50 }),
      expect.objectContaining({ name: 'Gastos', diff_cents: 0 }),
    ]);
  });

  it('si se mezclan métodos pero la suma cuadra, el general queda en cero', () => {
    const rows = compareMethods(
      [
        { name: 'Efectivo', cents: 1000 },
        { name: 'Datáfono', cents: 400 },
        { name: 'Transferencia', cents: 100 },
        { name: 'Gastos', cents: 50 },
      ],
      [
        { name: 'Efectivo', cents: 800 },
        { name: 'Datáfono', cents: 600 },
        { name: 'Transferencia', cents: 100 },
        { name: 'Gastos', cents: 50 },
      ],
    );
    expect(rows.some((row) => row.diff_cents !== 0)).toBe(true);
    expect(netDifferences(rows.map((row) => row.diff_cents))).toBe(0);
  });
});

describe('cashierSummariesFromDay', () => {
  it('agrupa descuadres por cajero y el general es la suma neta', () => {
    const rows = cashierSummariesFromDay([
      { cashier: 'laura', shift: 'Mañana', declared: 100, sales: 110, difference: -10 },
      { cashier: 'luna', shift: 'Noche', declared: 80, sales: 75, difference: 5 },
    ]);
    expect(rows).toEqual([
      expect.objectContaining({ cashier: 'laura', difference_cents: -10 }),
      expect.objectContaining({ cashier: 'luna', difference_cents: 5 }),
    ]);
    expect(netDifferences(rows.map((row) => row.difference_cents))).toBe(-5);
  });
});

describe('ventas del POS en confirmación de tesorería', () => {
  it('suma gastos al efectivo del cajero y no usa categoría de gastos del sistema', () => {
    expect(cashierPosReported({ cash: 800, card: 400, transfer: 100, expenses: 200 })).toEqual([
      { name: 'Efectivo', cents: 1000 },
      { name: 'Datáfono', cents: 400 },
      { name: 'Transferencia', cents: 100 },
    ]);
    expect(cashierPosReported({ cash: 0, card: 0, transfer: 1_000_000, expenses: 0 }, { transferDeductionCents: 150_000 })).toEqual([
      { name: 'Efectivo', cents: 0 },
      { name: 'Datáfono', cents: 0 },
      { name: 'Transferencia', cents: 850_000 },
    ]);
    expect(categoryDiscountSplit(-80_000, 30_000)).toEqual({
      categoryFaltanteCents: 80_000,
      cashierCents: 50_000,
      companyCents: 30_000,
    });
    expect(treasuryChargeSummary({
      generalDiffCents: -20_000,
      fakeCashierCents: 50_000,
      fakeCompanyCents: 30_000,
    })).toEqual({
      generalDiffCents: -20_000,
      generalFaltanteCents: 20_000,
      fakeCashierCents: 50_000,
      fakeCompanyCents: 30_000,
      fakeTotalCents: 80_000,
      cashierCents: 70_000,
      companyCents: 30_000,
    });
    expect(posSalesFromTreasury([
      { name: 'Efectivo', cents: 10 },
      { name: 'Gastos', cents: 5 },
      { name: 'Datáfono', cents: 20 },
    ])).toEqual([
      { name: 'Efectivo', cents: 10 },
      { name: 'Datáfono', cents: 20 },
    ]);
  });

  it('rechaza una suma de categorías mayor que las ventas del sistema', () => {
    expect(treasurySalesExceedSystem([
      { name: 'Efectivo', cents: 600 },
      { name: 'Datáfono', cents: 400 },
      { name: 'Transferencia', cents: 100 },
    ], 1000)).toBe(true);
    expect(treasurySalesExceedSystem([
      { name: 'Efectivo', cents: 500 },
      { name: 'Datáfono', cents: 400 },
      { name: 'Transferencia', cents: 100 },
    ], 1000)).toBe(false);
  });
});
