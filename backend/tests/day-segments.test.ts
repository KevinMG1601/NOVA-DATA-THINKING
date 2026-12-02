import { describe, expect, it } from 'vitest';
import { segmentOwningTransfer, sumSegments } from '../src/modules/cuadres/day-segments.js';

describe('total del día', () => {
  it('suma arqueo y cuadre', () => {
    expect(sumSegments([
      { cash: 100, card: 50, transfer: 20, expenses: 10, declared: 180, sales: 170 },
      { cash: 40, card: 10, transfer: 0, expenses: 5, declared: 55, sales: 60 },
    ])).toEqual({
      cash: 140,
      card: 60,
      transfer: 20,
      expenses: 15,
      declared: 235,
      sales: 230,
    });
  });

  it('asigna el comprobante del día al primer arqueo', () => {
    const first = { id: 'a', transferEvidence: null };
    const second = { id: 'b', transferEvidence: null };
    expect(segmentOwningTransfer([first, second], 'foto', ['foto'])?.id).toBe('a');
    expect(segmentOwningTransfer(
      [{ id: 'a', transferEvidence: ['foto'] }, { id: 'b', transferEvidence: ['otra'] }],
      'otra',
      ['foto', 'otra'],
    )?.id).toBe('b');
  });

  it('no inventa ventas si a un tramo le faltan', () => {
    expect(sumSegments([
      { cash: 10, card: 0, transfer: 0, expenses: 0, declared: 10, sales: 10 },
      { cash: 5, card: 0, transfer: 0, expenses: 0, declared: 5, sales: null },
    ]).sales).toBeNull();
  });
});
