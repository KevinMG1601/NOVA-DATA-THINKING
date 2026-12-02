import { describe, expect, it } from 'vitest';
import { syncTransferItems, transferItemsTotalCOP } from './transferItems';

describe('transferencias por comprobante', () => {
  it('conserva el valor y la etiqueta al volver a sincronizar las fotos', () => {
    const current = [{ id: 'a', amount: '12000', label: 'decoracion' as const }];
    expect(syncTransferItems(current, ['a', 'b', 'a'])).toEqual([
      { id: 'a', amount: '12000', label: 'decoracion' },
      { id: 'b', amount: '', label: '' },
    ]);
  });

  it('suma los valores y no pide un total aparte', () => {
    expect(transferItemsTotalCOP([
      { id: 'a', amount: '10000', label: '' },
      { id: 'b', amount: '2500', label: 'decoracion' },
    ])).toBe(12500);
  });
});
