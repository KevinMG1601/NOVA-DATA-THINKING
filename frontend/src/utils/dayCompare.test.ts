import { describe, expect, it } from 'vitest';
import { cashierCategoryReport, cashierPosReported, compareMethods, methodsTotal, POS_METHODS, treasuryChargeSummary, treasuryGeneralReport, treasuryOutcomeCents, treasuryOutcomeHint, treasurySumExceedsSales } from './dayCompare';

describe('comparación de Tesorería', () => {
  it('compara ventas por categoría y conserva la diferencia calculada', () => {
    const rows = compareMethods(
      [
        { name: 'Efectivo', cents: 492000000 },
        { name: 'Datáfono', cents: 289050000 },
        { name: 'Transferencia', cents: 32000000 },
        { name: 'Gastos', cents: -7555500 },
      ],
      [
        { name: 'Efectivo', cents: 490000000 },
        { name: 'Datáfono', cents: 290050000 },
        { name: 'Transferencia', cents: 31000000 },
        { name: 'Gastos', cents: -7555500 },
      ],
    );
    expect(rows.find((row) => row.name === 'Efectivo')?.diff_cents).toBe(2000000);
    expect(rows.find((row) => row.name === 'Datáfono')?.diff_cents).toBe(-1000000);
    expect(rows.find((row) => row.name === 'Gastos')?.diff_cents).toBe(0);
  });

  it('suma gastos al efectivo del cajero porque el POS no tiene esa categoría', () => {
    expect(cashierPosReported({ cash: 80000, expenses: 20000, card: 40000, transfer: 10000 })).toEqual([
      { name: 'Efectivo', cents: 100000 },
      { name: 'Datáfono', cents: 40000 },
      { name: 'Transferencia', cents: 10000 },
    ]);
  });

  it('saca diferencias por categoría y luego la diferencia de los totales', () => {
    const reported = cashierPosReported({ cash: 800, expenses: 200, card: 400, transfer: 100 });
    const system = [
      { name: 'Efectivo', cents: 900 },
      { name: 'Datáfono', cents: 400 },
      { name: 'Transferencia', cents: 50 },
    ];
    const rows = compareMethods(reported, system, POS_METHODS);
    expect(rows).toHaveLength(3);
    expect(rows.find((row) => row.name === 'Efectivo')?.diff_cents).toBe(100);
    expect(rows.find((row) => row.name === 'Datáfono')?.diff_cents).toBe(0);
    expect(rows.find((row) => row.name === 'Transferencia')?.diff_cents).toBe(50);
    expect(methodsTotal(reported) - methodsTotal(system)).toBe(150);
  });

  it('el reporte por categoría de Tesorería no resta las transferencias rechazadas', () => {
    expect(cashierCategoryReport({ cash: 80_000, card: 40_000, transfer: 1_000_000_00, expenses: 20_000 })).toEqual([
      { name: 'Efectivo', cents: 80_000 },
      { name: 'Datáfono', cents: 40_000 },
      { name: 'Transferencia', cents: 1_000_000_00 },
      { name: 'Gastos', cents: 20_000 },
    ]);
  });

  it('el reporte general muestra venta, reporte, diferencia, rechazadas y descuento', () => {
    expect(treasuryGeneralReport({
      sales: 1_000_000_00,
      declared: 980_000_00,
      differenceCents: -200_000_00,
      rejectedCents: 50_000_00,
      cashierRejectedCents: 30_000_00,
    })).toEqual({
      sales: 1_000_000_00,
      declared: 980_000_00,
      difference: -200_000_00,
      rejectedCents: 50_000_00,
      generalDiscountCents: 230_000_00,
    });
  });

  it('puede restar transferencias rechazadas solo si se pide explícitamente', () => {
    expect(cashierPosReported(
      { cash: 0, expenses: 0, card: 0, transfer: 1_000_000_00 },
      { transferDeductionCents: 150_000_00 },
    )).toEqual([
      { name: 'Efectivo', cents: 0 },
      { name: 'Datáfono', cents: 0 },
      { name: 'Transferencia', cents: 850_000_00 },
    ]);
  });

  it('separa el cuadre general de una transferencia falsa', () => {
    expect(treasuryChargeSummary({
      generalDiffCents: -20_000_00,
      fakeCashierCents: 50_000_00,
      fakeCompanyCents: 30_000_00,
    })).toEqual({
      generalDiffCents: -20_000_00,
      generalFaltanteCents: 20_000_00,
      fakeCashierCents: 50_000_00,
      fakeCompanyCents: 30_000_00,
      fakeTotalCents: 80_000_00,
      cashierCents: 70_000_00,
      companyCents: 30_000_00,
    });
    expect(treasuryChargeSummary({
      generalDiffCents: 15_000_00,
      fakeCashierCents: 50_000_00,
      fakeCompanyCents: 0,
    }).cashierCents).toBe(50_000_00);
  });

  it('la suma de categorías no puede superar las ventas del sistema', () => {
    expect(treasurySumExceedsSales(1000, 900)).toBe(true);
    expect(treasurySumExceedsSales(900, 1000)).toBe(false);
    expect(treasurySumExceedsSales(1000, 1000)).toBe(false);
    expect(treasurySumExceedsSales(1, null)).toBe(false);
  });

  it('la deducción de transferencias no deja el método en negativo', () => {
    expect(cashierPosReported(
      { cash: 0, expenses: 0, card: 0, transfer: 100 },
      { transferDeductionCents: 500 },
    )[2]).toEqual({ name: 'Transferencia', cents: 0 });
    expect(cashierPosReported(
      { cash: 10, expenses: 0, card: 0, transfer: 100 },
      { transferDeductionCents: -40 },
    )[2].cents).toBe(100);
  });

  it('si falta un método en el reporte, la diferencia parte de cero', () => {
    const rows = compareMethods([{ name: 'Efectivo', cents: 80 }], [], POS_METHODS);
    expect(rows.find((row) => row.name === 'Datáfono')).toEqual({
      name: 'Datáfono',
      reported_cents: 0,
      treasury_cents: 0,
      diff_cents: 0,
    });
    expect(rows.find((row) => row.name === 'Efectivo')?.diff_cents).toBe(80);
  });

  it('un reporte mayor que la venta es sobrante, no un cuadre exacto', () => {
    const report = treasuryGeneralReport({
      sales: 19_229_750_00,
      declared: 19_255_350_00,
      differenceCents: 25_600_00,
    });
    expect(report.generalDiscountCents).toBe(0);
    expect(treasuryOutcomeCents(report.difference, report.generalDiscountCents)).toBe(25_600_00);
    expect(treasuryOutcomeCents(-20_000_00, 20_000_00)).toBe(-20_000_00);
    expect(treasuryOutcomeCents(0, 0)).toBe(0);
  });

  it('con sobrante y descuento por rechazos muestra el neto, no oculta el descuento', () => {
    expect(treasuryOutcomeCents(25_600_00, 10_000_00)).toBe(15_600_00);
    expect(treasuryOutcomeHint(25_600_00, 10_000_00)).toMatch(/descuento/i);
    expect(treasuryOutcomeHint(25_600_00, 0)).toMatch(/No hay descuento/);
  });

  it('el reporte general usa cero cuando aún no hay venta confirmada', () => {
    expect(treasuryGeneralReport({ sales: null, declared: 10_000 })).toEqual({
      sales: 0,
      declared: 10_000,
      difference: 10_000,
      rejectedCents: 0,
      generalDiscountCents: 0,
    });
    expect(treasuryChargeSummary({
      generalDiffCents: -1,
      fakeCashierCents: -5,
      fakeCompanyCents: -9,
    }).fakeTotalCents).toBe(0);
  });
});
