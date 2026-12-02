import { describe, expect, it } from 'vitest';
import { eachDay, monthRange } from './dates';
import { dailyTotals, smoothPath } from './history';

describe('histórico diario', () => {
  it('arma los días del mes y suma ventas por sede', () => {
    expect(monthRange('2026-09-11')).toEqual({ from: '2026-09-01', to: '2026-09-30' });
    expect(eachDay('2026-09-07', '2026-09-09')).toEqual(['2026-09-07', '2026-09-08', '2026-09-09']);
    expect(dailyTotals(
      [
        { date: '2026-09-07', branch: 'a', sales: 1000 },
        { date: '2026-09-07', branch: 'b', sales: 400 },
        { date: '2026-09-08', branch: 'a', sales: 200 },
      ],
      ['2026-09-07', '2026-09-08', '2026-09-09'],
      'a',
    )).toEqual([1000, 200, 0]);
  });

  it('el recaudo diario no cuenta transferencias rechazadas', () => {
    expect(dailyTotals(
      [
        {
          date: '2026-09-07',
          branch: 'a',
          declared: 1_000_000_00,
          transfer_reviews: [{ status: 'Rechazada', amountCents: 500_000_00 }],
        },
      ],
      ['2026-09-07'],
      'a',
      'declared',
    )).toEqual([500_000_00]);
  });

  it('dibuja una curva continua', () => {
    expect(smoothPath([{ x: 0, y: 10 }])).toBe('M 0 10');
    expect(smoothPath([{ x: 0, y: 10 }, { x: 10, y: 20 }])).toContain('C');
    expect(smoothPath([])).toBe('');
  });

  it('sin sede suma todas y trata la venta vacía como cero', () => {
    expect(dailyTotals(
      [
        { date: '2026-09-07', branch: 'a', sales: null },
        { date: '2026-09-07', branch: 'b', sales: 400 },
      ],
      ['2026-09-07'],
      '',
    )).toEqual([400]);
    expect(dailyTotals(
      [{ date: '2026-09-07', branch: 'a', declared: 80_000 }],
      ['2026-09-07'],
      'a',
      'declared',
    )).toEqual([80_000]);
  });
});
