import { describe, expect, it } from 'vitest';
import { buildCashEvidenceItems } from './CashEvidence';

const cash = {
  evidence: 'dataphone-1',
  card_evidence: ['dataphone-1', 'dataphone-2'],
  transfer_evidence: ['transfer-1', 'transfer-1'],
  pos_evidence: 'pos-1',
  pos_evidence_extra: ['pos-1', 'pos-2'],
  sales_evidence: null,
  discount_evidence: null,
  created_at: '2026-09-25T10:00:00.000Z',
  reviewed_at: null,
  confirmed_at: null,
};

describe('buildCashEvidenceItems', () => {
  it('muestra una sola vez la foto que está en el campo principal y en las extras', () => {
    const items = buildCashEvidenceItems(cash, { scope: 'cashier' });
    expect(items.map((item) => item.id)).toEqual(['dataphone-1', 'dataphone-2', 'transfer-1', 'pos-1', 'pos-2']);
    expect(items.map((item) => item.label)).toEqual([
      'Cierre datáfono 1',
      'Cierre datáfono 2',
      'Foto de transferencia 1',
      'Tirilla de cierre POS 1',
      'Tirilla de cierre POS 2',
    ]);
  });

  it('deja el nombre en singular cuando la única foto venía repetida', () => {
    const items = buildCashEvidenceItems({
      ...cash,
      card_evidence: ['dataphone-1'],
      transfer_evidence: [],
      pos_evidence_extra: ['pos-1'],
    }, { scope: 'cashier' });
    expect(items.map((item) => item.label)).toEqual(['Cierre datáfono', 'Tirilla de cierre POS']);
  });

  it('no repite transferencias cuando la revisión de tesorería ya las muestra aparte', () => {
    const items = buildCashEvidenceItems(cash, { scope: 'cashier', omitTransfers: true });
    expect(items.map((item) => item.id)).toEqual(['dataphone-1', 'dataphone-2', 'pos-1', 'pos-2']);
  });
});
