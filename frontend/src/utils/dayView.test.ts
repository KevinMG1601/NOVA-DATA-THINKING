import { describe, expect, it } from 'vitest';
import { arqueoTimeCaption, evidenceForArqueo, oneCashPerDay, orderedArqueos, segmentGap, segmentAsCash } from './dayView';
import { CASH_CONFIRMED, type CashClosing, type CashDaySegment } from '@/types';
import { confirmedDifferenceCents, sumNegativeDifferences } from './difference';

const segments = [
  { id: 'b', kind: 'cierre', sequence: 2 },
  { id: 'a', kind: 'arqueo', sequence: 1 },
];

describe('arqueos del día', () => {
  it('ordena los arqueos y la lista deja un cuadre por día', () => {
    expect(orderedArqueos(segments).map((row) => row.id)).toEqual(['a', 'b']);
    const rows = oneCashPerDay([
      { id: 'mañana', branch: 'norte', date: '2026-11-23', cashier: 'laura', closing_kind: 'legacy', created_at: '2026-11-23T12:00:00.000Z' },
      { id: 'noche', branch: 'norte', date: '2026-11-23', cashier: 'laura', closing_kind: 'legacy', created_at: '2026-11-23T22:00:00.000Z' },
      { id: 'otro', branch: 'norte', date: '2026-11-23', cashier: 'diego', closing_kind: 'day', created_at: '2026-11-23T18:00:00.000Z' },
    ]);
    expect(rows.map((row) => row.id)).toEqual(['mañana', 'noche', 'otro']);
    expect(arqueoTimeCaption(0, ['17:00', '14:41'])).toBe('5:00 p. m.');
    expect(arqueoTimeCaption(1, ['17:00', '14:41'])).toBe('Empieza a las 5:00 p. m. y termina a las 2:41 p. m.');
    expect(evidenceForArqueo(1, ['t2'], [null], ['t1', 't2'])).toEqual(['t2']);
    expect(evidenceForArqueo(1, null, [null], ['t1'])).toEqual([]);
    expect(evidenceForArqueo(0, null, [null], ['t1'])).toEqual(['t1']);
    expect(segmentGap(5, 5)).toBe(0);
    expect(segmentGap(369, 349)).toBe(-20);
    expect(segmentGap(null, 5)).toBeNull();
  });
});
describe('arqueo como cuadre', () => {
  it('conserva id y versión del día y toma valores y fotos del arqueo', () => {
    const day = { id: 'dia', version: 4, date: '2026-11-23', cash: 300, card: 50, transfer: 20, expenses: 0, declared: 370, sales: 360, notes: 'día' } as CashClosing;
    const cierre: CashDaySegment = {
      id: 'c', kind: 'cierre', sequence: 2, time_label: '22:00', cash: 100, card: 30, transfer: 20, expenses: 5, declared: 155,
      sales: 150, difference: 5, notes: 'noche', pos_evidence: '["p1","p2"]', transfer_evidence: ['t1'], status: 'Creado por cajero',
      transfer_reviews: [{ evidenceId: 't1', declaredCents: 99, status: 'Pendiente' }],
    };
    const view = segmentAsCash(day, cierre);
    expect(view).toMatchObject({ id: 'dia', version: 4, cash: 100, card: 30, declared: 155, sales: 150, notes: 'noche' });
    expect(view.pos_evidence).toBe('p1');
    expect(view.pos_evidence_extra).toEqual(['p2']);
    expect(view.transfer_evidence).toEqual(['t1']);
    expect(view.transfer).toBe(20);
    expect(segmentAsCash(day, null)).toBe(day);
  });
});

describe('lista de cuadres', () => {
  it('deja un cierre por día y cuenta los faltantes de todos los cuadres de jornada', () => {
    const rows = oneCashPerDay([
      { id: 'm', branch: 'norte', date: '2026-11-22', cashier: 'laura', closing_kind: 'legacy', created_at: '2026-11-22T12:00:00.000Z', status: CASH_CONFIRMED, discount_cents: 500_000 },
      { id: 'n', branch: 'norte', date: '2026-11-22', cashier: 'laura', closing_kind: 'legacy', created_at: '2026-11-22T22:00:00.000Z', status: CASH_CONFIRMED, discount_cents: 300_000 },
      { id: 'd1', branch: 'norte', date: '2026-11-23', cashier: 'laura', closing_kind: 'day', created_at: '2026-11-23T12:00:00.000Z', status: 'Cancelado', discount_cents: 0 },
      { id: 'd2', branch: 'norte', date: '2026-11-23', cashier: 'laura', closing_kind: 'day', created_at: '2026-11-23T13:00:00.000Z', status: CASH_CONFIRMED, discount_cents: 200_000 },
    ]);
    expect(rows.map((row) => row.id)).toEqual(['m', 'n', 'd2']);
    const confirmed = rows.filter((row) => row.status === CASH_CONFIRMED);
    expect(sumNegativeDifferences(confirmed.map((row) => confirmedDifferenceCents(row)))).toBe(-1_000_000);
  });
});
