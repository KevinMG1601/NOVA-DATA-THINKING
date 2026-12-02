import { describe, expect, it } from 'vitest';
import { renderSalesPdf } from '../src/modules/cuadres/report-pdf.js';
import { assertSalesPhotoCount, SALES_PDF_PHOTO_LIMIT } from '../src/modules/cuadres/report.service.js';
import { AppError } from '../src/shared/errors.js';
import { closingDifference, confirmedTransferCents, salesBranchRows, sumSalesRows, cashierChargeCents } from '../src/modules/cuadres/report.math.js';
import type { ReportClosing } from '../src/modules/cuadres/report.math.js';

function closing(partial: Partial<ReportClosing> & Pick<ReportClosing, 'id' | 'branch'>): ReportClosing {
  return {
    date: '2026-09-23',
    shift: 'Mañana',
    cashier: 'c1',
    cash: 0,
    card: 0,
    transfer: 0,
    expenses: 0,
    sales: 0,
    declared: 0,
    treasurySales: [],
    difference: null,
    calculatedDifference: null,
    discountCents: null,
    shots: [],
    adminCorrectionCount: 0,
    transferReviews: [],
    ...partial,
  };
}

describe('reporte de ventas', () => {
  it('suma los cuadres del día y deja en transferencias solo lo confirmado en banco', () => {
    const rows = [
      closing({
        id: 'a',
        branch: 'norte',
        sales: 5_000_000_00,
        cash: 2_000_000_00,
        card: 2_000_000_00,
        transfer: 1_500_000_00,
        expenses: 100_000_00,
        transferReviews: [
          { evidenceId: '1', status: 'Confirmada en banco', declaredCents: 1_000_000_00 },
          { evidenceId: '2', status: 'Rechazada', amountCents: 400_000_00, chargeTo: 'cashier' },
          { evidenceId: '3', status: 'Rechazada', amountCents: 100_000_00, chargeTo: 'duplicate' },
        ],
      }),
      closing({
        id: 'b',
        branch: 'norte',
        sales: 2_000_000_00,
        cash: 1_000_000_00,
        card: 800_000_00,
        transfer: 200_000_00,
        expenses: 0,
      }),
    ];
    const [norte] = salesBranchRows(rows, ['norte', 'sur']);
    expect(norte?.sales).toBe(7_000_000_00);
    expect(norte?.transfer).toBe(1_200_000_00);
    expect(norte?.cashierTotal).toBe(2_000_000_00 + 2_000_000_00 + 1_000_000_00 + 100_000_00 + 1_000_000_00 + 800_000_00 + 200_000_00);
    expect(salesBranchRows(rows, ['sur'])[0]?.closings).toBe(0);
    expect(sumSalesRows(salesBranchRows(rows, ['norte'])).sales).toBe(7_000_000_00);
  });

  it('una duplicada no deja sobrante ni falta: la fila y el total quedan en cero', () => {
    const row = closing({
      id: 'dup',
      branch: 'norte',
      sales: 100,
      cash: 90,
      transfer: 20,
      difference: 10,
      transferReviews: [
        { evidenceId: 'real', status: 'Confirmada en banco', declaredCents: 10 },
        { evidenceId: 'dup', status: 'Rechazada', amountCents: 10, declaredCents: 10, chargeTo: 'duplicate' },
      ],
    });
    const table = salesBranchRows([row], ['norte']);
    expect(closingDifference(row)).toBe(0);
    expect(table[0]?.difference).toBe(0);
    expect(sumSalesRows(table).difference).toBe(0);
  });

  it('una rechazada al cajero sale del recaudo y queda igual en la fila y en el total', () => {
    const row = closing({
      id: 'rej',
      branch: 'norte',
      sales: 100,
      cash: 90,
      transfer: 10,
      difference: 0,
      transferReviews: [
        { evidenceId: 'bad', status: 'Rechazada', amountCents: 10, declaredCents: 10, chargeTo: 'cashier' },
      ],
    });
    const table = salesBranchRows([row], ['norte']);
    expect(closingDifference(row)).toBe(-10);
    expect(table[0]?.difference).toBe(-10);
    expect(sumSalesRows(table).difference).toBe(-10);
  });

  it('un millón en transferencia con 100 mil rechazados muestra 900 mil', () => {
    const row = closing({
      id: 'neto',
      branch: 'norte',
      transfer: 1_000_000_00,
      transferReviews: [
        { evidenceId: 'ok', status: 'Confirmada en banco', declaredCents: 900_000_00 },
        { evidenceId: 'bad', status: 'Rechazada', amountCents: 100_000_00, declaredCents: 100_000_00, chargeTo: 'cashier' },
      ],
    });
    expect(confirmedTransferCents(row)).toBe(900_000_00);
    expect(salesBranchRows([row], ['norte'])[0]?.transfer).toBe(900_000_00);
  });

  it('si la confirmada no trae valor por comprobante, igual resta la rechazada del total', () => {
    const row = closing({
      id: 'sin-desglose',
      branch: 'norte',
      transfer: 1_000_000_00,
      transferReviews: [
        { evidenceId: 'ok', status: 'Confirmada en banco' },
        { evidenceId: 'bad', status: 'Rechazada', amountCents: 100_000_00, chargeTo: 'cashier' },
      ],
    });
    expect(confirmedTransferCents(row)).toBe(900_000_00);
  });

  it('una duplicada no entra al banco', () => {
    expect(confirmedTransferCents(closing({
      id: 'd',
      branch: 'norte',
      transfer: 50_000_00,
      transferReviews: [{ evidenceId: 'x', status: 'Rechazada', amountCents: 50_000_00, chargeTo: 'duplicate', declaredCents: 50_000_00 }],
    }))).toBe(0);
  });

  it('el descuadre del cajero usa el descuento confirmado', () => {
    expect(cashierChargeCents(closing({ id: 'c', branch: 'norte', discountCents: 80_000_00 }))).toBe(80_000_00);
  });

  it('el PDF de ventas queda como archivo', async () => {
    const pdf = await renderSalesPdf({
      date: '2026-09-23',
      shift: '',
      columns: [{ name: 'Norte', sales: 700_000_00, cash: 300_000_00, card: 200_000_00, transfer: 100_000_00, expenses: 50_000_00, difference: -50_000_00, closings: 1 }],
      totals: { sales: 700_000_00, cash: 300_000_00, card: 200_000_00, transfer: 100_000_00, expenses: 50_000_00, difference: -50_000_00 },
      closings: [{
        branch_name: 'Norte',
        cashier_name: 'Laura Gómez',
        shift: 'Mañana',
        sales: 700_000_00,
        cash: 300_000_00,
        card: 200_000_00,
        transfer: 100_000_00,
        expenses: 50_000_00,
        difference: -50_000_00,
        reported_transfer: 100_000_00,
        declared: 650_000_00,
        system_cash: 300_000_00,
        system_card: 200_000_00,
        system_transfer: 150_000_00,
      }],
    });
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
  });

  it('el PDF pinta la misma diferencia en la fila y en el total', async () => {
    const row = closing({
      id: 'dup',
      branch: 'norte',
      sales: 100,
      cash: 90,
      transfer: 20,
      transferReviews: [
        { evidenceId: 'real', status: 'Confirmada en banco', declaredCents: 10 },
        { evidenceId: 'dup', status: 'Rechazada', declaredCents: 10, chargeTo: 'duplicate' },
      ],
    });
    const [norte] = salesBranchRows([row], ['norte']);
    const difference = closingDifference(row);
    const pdf = await renderSalesPdf({
      date: '2026-09-23',
      shift: '',
      columns: [{ name: 'Norte', sales: 100, cash: 90, card: 0, transfer: 10, expenses: 0, difference, closings: 1 }],
      totals: { ...sumSalesRows([norte!]), difference },
      closings: [{
        branch_name: 'Norte',
        cashier_name: 'Laura Gómez',
        shift: 'Mañana',
        sales: 100,
        cash: 90,
        card: 0,
        transfer: 10,
        expenses: 0,
        difference,
      }],
    });
    expect(difference).toBe(0);
    expect(norte?.difference).toBe(difference);
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
  });

  it('el PDF de ventas suma los cuadres de la sede en una sola comparación', async () => {
    const pdf = await renderSalesPdf({
      date: '2026-09-23',
      shift: '',
      columns: [{ name: 'Norte', sales: 200, cash: 80, card: 40, transfer: 20, expenses: 10, difference: 0, closings: 2 }],
      totals: { sales: 200, cash: 80, card: 40, transfer: 20, expenses: 10, difference: 0 },
      closings: [
        {
          branch_name: 'Norte',
          cashier_name: 'Laura Gómez',
          shift: 'Mañana',
          sales: 100,
          cash: 40,
          card: 20,
          transfer: 10,
          reported_transfer: 30,
          expenses: 5,
          difference: 0,
          declared: 95,
          system_cash: 50,
          system_card: 20,
          system_transfer: 20,
        },
        {
          branch_name: 'Norte',
          cashier_name: 'Diego Ruiz',
          shift: 'Noche',
          sales: 100,
          cash: 40,
          card: 20,
          transfer: 10,
          reported_transfer: 10,
          expenses: 5,
          difference: 0,
          declared: 75,
          system_cash: 40,
          system_card: 20,
          system_transfer: 10,
        },
      ],
    });
    expect(pdf.subarray(0, 4).toString()).toBe('%PDF');
  });

  it('un día con demasiadas fotos no arranca el PDF', () => {
    expect(() => assertSalesPhotoCount(SALES_PDF_PHOTO_LIMIT)).not.toThrow();
    try {
      assertSalesPhotoCount(SALES_PDF_PHOTO_LIMIT + 1);
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(AppError);
      expect((error as AppError).status).toBe(413);
      expect((error as AppError).message).toContain(String(SALES_PDF_PHOTO_LIMIT + 1));
    }
  });
});
