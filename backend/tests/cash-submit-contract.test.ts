import { describe, expect, it } from 'vitest';
import { canClaimCashDraft, collectCardPhotos, draftUpsertMode } from '../src/modules/cuadres/cash-input.js';
import { buildCashierTransferReviews } from '../src/modules/cuadres/transfer-reviews.js';
import { cashCreateSchema, cashDraftSchema } from '../src/modules/validation-schemas.js';
import { CASH_DRAFT, DENOMINATIONS, SHIFTS } from '../src/shared/types.js';

/** Claves que el frontend puede mandar en POST /api/cash (schema .strict()). */
const CASH_CREATE_KEYS = new Set([
  'branch',
  'date',
  'shift',
  'cashier',
  'opening',
  'cash',
  'card',
  'transfer',
  'denominations',
  'notes',
  'notes_evidence',
  'evidence',
  'card_evidence',
  'transfer_evidence',
  'transfer_items',
  'pos_evidence',
  'creation_reason',
  'draft_id',
  'id',
]);

function fullDenoms(overrides: Record<string, number> = {}) {
  return Object.fromEntries(DENOMINATIONS.map((value) => [value, overrides[value] ?? 0]));
}

/** Réplica del JSON que arma el cajero al enviar (buildSubmitPayload + JSON.stringify). */
function cashierLivePayload(overrides: Record<string, unknown> = {}) {
  return {
    branch: 'ef5d172953a1455a8f78e0168dfe9118',
    date: '2026-09-25',
    shift: 'Mañana',
    cash: 3211200,
    card: '6703500',
    transfer: '730500',
    notes: '',
    evidence: 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
    card_evidence: [] as string[],
    pos_evidence: 'bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb',
    transfer_evidence: [
      'f0e152ec76aa4ef08169ee1bc698318d',
      'f63451ef876b4a7db993911f848c57b2',
    ],
    transfer_items: [
      { id: 'f0e152ec76aa4ef08169ee1bc698318d', amount: '223500', label: null as string | null },
      { id: 'f63451ef876b4a7db993911f848c57b2', amount: '69000', label: 'decoracion' as string | null },
    ],
    denominations: fullDenoms({ '100000': 19, '50000': 22, '20000': 2, '5000': 20, '2000': 34, '1000': 3, '200': 1 }),
    draft_id: '6c0321bc43354bd3ba222f80aebdec9f',
    ...overrides,
  };
}

describe('contrato de envío de cuadre del cajero', () => {
  it('acepta el payload vivo con transfer_items y label nulo', () => {
    const payload = cashierLivePayload();
    expect(() => cashCreateSchema.parse(payload)).not.toThrow();
    expect(Object.keys(payload).every((key) => CASH_CREATE_KEYS.has(key))).toBe(true);
  });

  it('acepta las tres jornadas oficiales y rechaza las viejas Tarde/Doble', () => {
    for (const shift of SHIFTS) {
      expect(() => cashCreateSchema.parse(cashierLivePayload({ shift }))).not.toThrow();
    }
    expect(() => cashCreateSchema.parse(cashierLivePayload({ shift: 'Tarde' }))).toThrow();
    expect(() => cashCreateSchema.parse(cashierLivePayload({ shift: 'Doble' }))).toThrow();
  });

  it('el enum del schema no se desincroniza de SHIFTS', () => {
    const shape = cashCreateSchema.shape.shift;
    for (const value of SHIFTS) {
      expect(shape.safeParse(value).success).toBe(true);
    }
  });

  it('acepta transfer_items vacío; evidence/pos nulos solo en borrador', () => {
    expect(() => cashDraftSchema.parse(cashierLivePayload({
      transfer: '0',
      transfer_evidence: [],
      transfer_items: [],
      evidence: null,
      pos_evidence: null,
    }))).not.toThrow();
    expect(() => cashCreateSchema.parse(cashierLivePayload({
      evidence: null,
      pos_evidence: null,
    }))).toThrow();
    expect(() => cashCreateSchema.parse(cashierLivePayload({
      evidence: '',
      pos_evidence: '',
    }))).toThrow();
  });

  it('rechaza campos desconocidos (el fallo original era transfer_items fuera del schema)', () => {
    expect(() => cashCreateSchema.parse(cashierLivePayload({ hack: 1 }))).toThrow();
  });

  it('el borrador usa el mismo contrato estricto', () => {
    const draft = cashierLivePayload({ cash: undefined, draft_id: undefined, id: 'draft-1' });
    expect(() => cashDraftSchema.parse(draft)).not.toThrow();
  });

  it('exige transfer_items con monto al enviar (no basta con las fotos)', () => {
    const ids = ['f0e152ec76aa4ef08169ee1bc698318d'];
    expect(() => buildCashierTransferReviews(ids, {
      transfer_items: [{ id: ids[0], amount: '223500', label: null }],
    }, { requireAmounts: true })).not.toThrow();
    expect(() => buildCashierTransferReviews(ids, {}, { requireAmounts: true })).toThrow(/valor de cada transferencia/);
    expect(() => buildCashierTransferReviews(ids, {
      transfer_items: [{ id: ids[0], amount: '0', label: null }],
    }, { requireAmounts: true })).toThrow(/valor de cada transferencia/);
    expect(() => buildCashierTransferReviews(ids, {}, { requireAmounts: false })).not.toThrow();
  });

  it('collectCardPhotos ignora evidence vacía y usa card_evidence', () => {
    expect(collectCardPhotos({ evidence: '', card_evidence: ['card2'] })).toEqual(['card2']);
    expect(collectCardPhotos({ evidence: 'card1', card_evidence: ['card2'] })).toEqual(['card1', 'card2']);
  });

  it('el cajero puede reclamar su borrador aunque lo haya creado un admin', () => {
    expect(canClaimCashDraft({
      status: CASH_DRAFT,
      createdBy: 'admin-1',
      cashier: 'cajero-1',
    }, 'cajero-1')).toBe(true);
    expect(canClaimCashDraft({
      status: CASH_DRAFT,
      createdBy: 'admin-1',
      cashier: 'cajero-1',
    }, 'cajero-2')).toBe(false);
    expect(canClaimCashDraft({
      status: CASH_DRAFT,
      createdBy: 'cajero-1',
      cashier: 'cajero-1',
    }, 'cajero-1')).toBe(true);
    expect(canClaimCashDraft({
      status: 'Creado por cajero',
      createdBy: 'cajero-1',
      cashier: 'cajero-1',
    }, 'cajero-1')).toBe(false);
  });

  it('el superadmin puede reclamar el borrador de otro cajero', () => {
    expect(canClaimCashDraft({
      status: CASH_DRAFT,
      createdBy: 'cajero-1',
      cashier: 'cajero-1',
    }, 'owner', 'superadmin')).toBe(true);
    expect(canClaimCashDraft({
      status: 'Creado por cajero',
      createdBy: 'cajero-1',
      cashier: 'cajero-1',
    }, 'owner', 'superadmin')).toBe(false);
    expect(canClaimCashDraft({
      status: CASH_DRAFT,
      createdBy: 'cajero-1',
      cashier: 'cajero-1',
    }, 'cajero-2', 'cajero')).toBe(false);
  });

  it('un id pedido que ya no existe no crea otro borrador', () => {
    expect(draftUpsertMode('abc', false)).toBe('missing');
    expect(draftUpsertMode('abc', true)).toBe('update');
    expect(draftUpsertMode(null, false)).toBe('create');
    expect(draftUpsertMode(null, true)).toBe('update');
  });
});
