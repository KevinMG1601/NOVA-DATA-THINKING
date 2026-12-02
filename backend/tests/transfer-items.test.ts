import { describe, expect, it } from 'vitest';
import { buildCashierTransferReviews, parseTransferReviews } from '../src/modules/cuadres/transfer-reviews.js';

describe('buildCashierTransferReviews', () => {
  it('suma cada comprobante y conserva la etiqueta de decoración', () => {
    const built = buildCashierTransferReviews(['a', 'b'], {
      transfer_items: [
        { id: 'a', amount: '10000', label: 'decoracion' },
        { id: 'b', amount: '2500', label: null },
      ],
    }, { requireAmounts: true });
    expect(built.totalCents).toBe(1250000);
    expect(built.reviews.map((row) => row.declaredCents)).toEqual([1000000, 250000]);
    expect(built.reviews.map((row) => row.label)).toEqual(['decoracion', null]);
  });

  it('exige valor cuando se envía el cuadre', () => {
    expect(() => buildCashierTransferReviews(['a'], {
      transfer_items: [{ id: 'a', amount: '0' }],
    }, { requireAmounts: true })).toThrow(/valor de cada transferencia/);
  });

  it('exige montos al enviar aunque no venga transfer_items', () => {
    expect(() => buildCashierTransferReviews(['a'], {}, { requireAmounts: true })).toThrow(/valor de cada transferencia/);
  });

  it('no infla el total si el mismo comprobante se repite en transfer_evidence', () => {
    const built = buildCashierTransferReviews(['a', 'a'], {
      transfer_items: [
        { id: 'a', amount: '10000', label: null },
      ],
    }, { requireAmounts: true });
    expect(built.totalCents).toBe(1000000);
    expect(built.reviews).toHaveLength(1);
  });

  it('la etiqueta sobrevive al leer la revisión', () => {
    const rows = parseTransferReviews([
      { evidenceId: 'a', status: 'Pendiente', declaredCents: 1000000, label: 'decoracion' },
    ], ['a']);
    expect(rows[0]).toMatchObject({ declaredCents: 1000000, label: 'decoracion' });
  });
});
