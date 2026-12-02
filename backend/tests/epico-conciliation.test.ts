import { describe, expect, it } from 'vitest';
import {
  buildConciliationRows,
  conciliationTotals,
  treasuryCategoryCents,
} from '../src/modules/epico/epico-conciliation.js';

describe('categorías de tesorería', () => {
  it('suma Efectivo Datáfono Transferencia y marca incomplete si falta desglose', () => {
    expect(treasuryCategoryCents(null).incomplete).toBe(true);
    const parsed = treasuryCategoryCents([
      { name: 'Efectivo', cents: 1000 },
      { name: 'Datáfono', cents: 2000 },
      { name: 'Transferencia', cents: 500 },
    ]);
    expect(parsed.incomplete).toBe(false);
    expect(parsed.buckets).toEqual({ efectivo: 1000, datafono: 2000, transferencia: 500, otros: 0 });
  });
});

describe('filas de conciliación', () => {
  it('notifica días sin confirmados y calcula la diferencia por categoría', () => {
    const emptyResumen = {
      count: 0,
      total_cents: 0,
      efectivo_cents: 0,
      datafono_cents: 0,
      transferencia_cents: 0,
      otros_cents: 0,
    };
    const epicoDay = {
      count: 2,
      total_cents: 3000,
      efectivo_cents: 1000,
      datafono_cents: 1500,
      transferencia_cents: 500,
      otros_cents: 0,
    };
    const byDay = new Map([
      ['2026-12-01', epicoDay],
      ['2026-12-02', emptyResumen],
    ]);
    const rows = buildConciliationRows({
      days: ['2026-12-01', '2026-12-02'],
      sedes: [{ branchId: 'norte', nombre: 'Alameda' }],
      confirmed: [{
        branch: 'norte',
        date: '2026-12-01',
        sales: 3500,
        treasurySales: [
          { name: 'Efectivo', cents: 1200 },
          { name: 'Datáfono', cents: 1500 },
          { name: 'Transferencia', cents: 800 },
        ],
      }],
      pending: [{ branch: 'norte', date: '2026-12-02' }],
      epicoByBranch: new Map([['norte', { ok: true, byDay }]]),
    });

    expect(rows).toHaveLength(2);
    const day1 = rows.find((row) => row.date === '2026-12-01')!;
    expect(day1.cash_status).toBe('ok');
    expect(day1.cash_sales_cents).toBe(3500);
    expect(day1.epico_sales_cents).toBe(3000);
    expect(day1.diff_cents).toBe(500);
    expect(day1.categories.efectivo.diff_cents).toBe(200);
    expect(day1.categories.transferencia.diff_cents).toBe(300);

    const day2 = rows.find((row) => row.date === '2026-12-02')!;
    expect(day2.cash_status).toBe('sin_confirmados');
    expect(day2.pending_count).toBe(1);
    expect(day2.cash_sales_cents).toBe(0);
    expect(day2.epico_sales_cents).toBe(0);

    const totals = conciliationTotals(rows);
    expect(totals.cash_sales_cents).toBe(3500);
    expect(totals.epico_sales_cents).toBe(3000);
    expect(totals.diff_cents).toBe(500);
    expect(totals.days_without_confirmed).toBe(1);
  });

  it('marca sin_cuadres cuando no hay registros ese día', () => {
    const rows = buildConciliationRows({
      days: ['2026-12-01'],
      sedes: [{ branchId: 'sur', nombre: 'Limonar' }],
      confirmed: [],
      pending: [],
      epicoByBranch: new Map([['sur', {
        ok: true,
        byDay: new Map([['2026-12-01', {
          count: 1,
          total_cents: 100,
          efectivo_cents: 100,
          datafono_cents: 0,
          transferencia_cents: 0,
          otros_cents: 0,
        }]]),
      }]]),
    });
    expect(rows[0]?.cash_status).toBe('sin_cuadres');
    expect(rows[0]?.diff_cents).toBe(-100);
  });
});
