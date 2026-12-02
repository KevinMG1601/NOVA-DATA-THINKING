import { describe, expect, it } from 'vitest';
import { appendUniqueIds, correctionIncludes, selectableCorrectionFields, splitCorrectionFields, suggestOwner } from '../src/modules/cuadres/correction-fields.js';
import { statusAfterCorrectionRequests } from '../src/shared/cash-status.js';
import { CASH_ADMIN_CORRECTION, CASH_CASHIER_CORRECTION, CASH_CORRECTIONS_PENDING } from '../src/shared/types.js';
import { parseTransferReviews, pendingTransferCount, transferCommentRequired, cashierTransferChargeCents, companyTransferAssumeCents, rejectedTransferCents, rejectedTransfersNeedCharge, transferAfterRemovingPhoto } from '../src/modules/cuadres/transfer-reviews.js';

describe('solicitudes de corrección', () => {
  it('una selección mixta crea dos grupos independientes', () => {
    const split = splitCorrectionFields(['cash', 'card', 'sales', 'review_notes']);
    expect(split.cashier).toEqual(['cash', 'card']);
    expect(split.admin).toEqual(['sales', 'review_notes']);
    expect(suggestOwner(['cash', 'sales'])).toBe('mixed');
    expect(statusAfterCorrectionRequests(['cashier', 'admin'], 'treasury')).toBe(CASH_CORRECTIONS_PENDING);
  });

  it('Tesorería puede dirigir la solicitud al cajero o al administrador', () => {
    expect(statusAfterCorrectionRequests(['cashier'], 'treasury')).toBe(CASH_CASHIER_CORRECTION);
    expect(statusAfterCorrectionRequests(['admin'], 'treasury')).toBe(CASH_ADMIN_CORRECTION);
    expect(selectableCorrectionFields('admin').map((field) => field.id)).toEqual(['sales', 'sales_evidence']);
  });

  it('datáfono y transferencias agrupan valor y evidencia, y no se pierden fotos anteriores', () => {
    expect(correctionIncludes(['card'], 'card_evidence')).toBe(true);
    expect(correctionIncludes(['transfer_evidence'], 'transfer')).toBe(true);
    expect(appendUniqueIds(['a', 'b'], ['b', 'c'])).toEqual(['a', 'b', 'c']);
    expect(appendUniqueIds(['a'], [])).toEqual(['a']);
  });
});

describe('transferencias', () => {
  it('reconstruye revisiones pendientes desde las fotos existentes', () => {
    const reviews = parseTransferReviews(null, ['a', 'b']);
    expect(reviews).toHaveLength(2);
    expect(pendingTransferCount(reviews)).toBe(2);
    const mixed = parseTransferReviews([
      { evidenceId: 'a', status: 'Confirmada en banco' },
    ], ['a', 'b']);
    expect(pendingTransferCount(mixed)).toBe(1);
    expect(pendingTransferCount(mixed) > 0).toBe(true);
  });

  it('rechazar una transferencia exige comentario', () => {
    expect(transferCommentRequired('Rechazada')).toBe(true);
    expect(transferCommentRequired('No encontrada')).toBe(false);
    expect(transferCommentRequired('Requiere aclaración')).toBe(false);
    expect(transferCommentRequired('Confirmada en banco')).toBe(false);
    expect(transferCommentRequired('Pendiente')).toBe(false);
  });

  it('conserva el valor de una transferencia rechazada', () => {
    const row = parseTransferReviews([
      { evidenceId: 'a', status: 'Rechazada', amountCents: 17500000, comment: 'No llegó al banco', chargeTo: 'cashier' },
    ], ['a'])[0];
    expect(row?.amountCents).toBe(17500000);
    expect(row?.comment).toBe('No llegó al banco');
    expect(row?.chargeTo).toBe('cashier');
  });

  it('separa lo que se descuenta al cajero de lo que asume la empresa', () => {
    const reviews = parseTransferReviews([
      { evidenceId: 'a', status: 'Rechazada', amountCents: 5000000, chargeTo: 'cashier' },
      { evidenceId: 'b', status: 'Rechazada', amountCents: 2000000, chargeTo: 'company' },
      { evidenceId: 'c', status: 'Rechazada', amountCents: 1000000 },
    ], ['a', 'b', 'c']);
    expect(cashierTransferChargeCents(reviews)).toBe(5000000);
    expect(companyTransferAssumeCents(reviews)).toBe(2000000);
    const withDuplicate = parseTransferReviews([
      { evidenceId: 'a', status: 'Rechazada', amountCents: 5000000, chargeTo: 'cashier' },
      { evidenceId: 'b', status: 'Rechazada', amountCents: 2000000, chargeTo: 'company' },
      { evidenceId: 'd', status: 'Rechazada', amountCents: 3000000, chargeTo: 'duplicate' },
    ], ['a', 'b', 'd']);
    expect(rejectedTransferCents(withDuplicate)).toBe(7000000);
    expect(cashierTransferChargeCents(withDuplicate)).toBe(5000000);
    expect(companyTransferAssumeCents(withDuplicate)).toBe(2000000);
    expect(rejectedTransfersNeedCharge(withDuplicate)).toBe(false);
    expect(rejectedTransferCents(reviews)).toBe(8000000);
    expect(rejectedTransfersNeedCharge(reviews)).toBe(true);
    expect(rejectedTransfersNeedCharge(reviews.filter((row) => row.evidenceId !== 'c'))).toBe(false);
  });

  it('al quitar una foto resta su valor y no deja el total en negativo', () => {
    expect(transferAfterRemovingPhoto(80_000, 30_000)).toBe(50_000);
    expect(transferAfterRemovingPhoto(10_000, 40_000)).toBe(0);
    expect(transferAfterRemovingPhoto(10_000, null)).toBe(10_000);
  });
});
