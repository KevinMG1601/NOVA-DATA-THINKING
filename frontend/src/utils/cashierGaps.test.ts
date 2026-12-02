import { describe, expect, it } from 'vitest';
import { CASH_CONFIRMED } from '@/types';
import { cashiersByGaps } from './cashierGaps';

describe('cajeros con más descuadres', () => {
  it('ordena por la cantidad de cuadres que no cuadraron y suma el faltante', () => {
    const ranked = cashiersByGaps([
      { cashier: 'ana', status: CASH_CONFIRMED, difference: 0, discount_cents: 500_000 },
      { cashier: 'ana', status: CASH_CONFIRMED, difference: -200_000, discount_cents: 0 },
      { cashier: 'luis', status: CASH_CONFIRMED, difference: 0, discount_cents: 1_200_000 },
      { cashier: 'luz', status: CASH_CONFIRMED, difference: 0, discount_cents: 0 },
    ]);
    expect(ranked.map((row) => row.cashier)).toEqual(['ana', 'luis']);
    expect(ranked[0]).toMatchObject({ count: 2, faltante: -700_000 });
    expect(ranked[1]).toMatchObject({ count: 1, faltante: -1_200_000 });
  });
});
