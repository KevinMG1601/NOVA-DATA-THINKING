import { describe, expect, it } from 'vitest';
import { cashierTransferChargeCents, companyTransferAssumeCents, nextPendingTransferIndex, rejectedTransferCents, rejectedTransfersNeedCharge, transferChargeLabel, transferCommentRequired, transferPhotoLabel, transferReviewTone, transferStatusBadge } from './transferReview';

describe('revisión de transferencias', () => {
  it('las confirmadas quedan en verde y las rechazadas piden comentario', () => {
    expect(transferReviewTone('Confirmada en banco')).toBe('confirmed');
    expect(transferReviewTone('Rechazada')).toBe('rejected');
    expect(transferReviewTone('Pendiente')).toBe('pending');
    expect(transferStatusBadge('Confirmada en banco')).toBe('Confirmada');
    expect(transferCommentRequired('Rechazada')).toBe(true);
    expect(transferCommentRequired('Confirmada en banco')).toBe(false);
    expect(transferCommentRequired('No encontrada')).toBe(false);
  });

  it('después de revisar una pasa a la siguiente pendiente', () => {
    const rows = [
      { status: 'Confirmada en banco' },
      { status: 'Pendiente' },
      { status: 'Rechazada' },
      { status: 'Pendiente' },
    ];
    expect(nextPendingTransferIndex(rows, 0)).toBe(1);
    expect(nextPendingTransferIndex(rows, 1)).toBe(3);
    expect(nextPendingTransferIndex(rows, 3)).toBe(1);
    expect(nextPendingTransferIndex([{ status: 'Confirmada en banco' }, { status: 'Rechazada' }], 0)).toBeNull();
  });

  it('la transferencia rechazada muestra su valor', () => {
    expect(transferPhotoLabel(1, { status: 'Rechazada', amountCents: 17500000 }, () => '$175.000')).toBe('Transferencia 2 · $175.000');
    expect(transferPhotoLabel(0, { status: 'Pendiente' }, () => '$0')).toBe('Transferencia 1');
  });

  it('una rechazada exige decidir si se descuenta al cajero o lo asume la empresa', () => {
    const cashier = { status: 'Rechazada', amountCents: 5000000, chargeTo: 'cashier' };
    const company = { status: 'Rechazada', amountCents: 2000000, chargeTo: 'company' };
    const pendingCharge = { status: 'Rechazada', amountCents: 1000000 };
    expect(cashierTransferChargeCents([cashier, company, pendingCharge])).toBe(5000000);
    expect(companyTransferAssumeCents([cashier, company, pendingCharge])).toBe(2000000);
    const duplicate = { status: 'Rechazada', amountCents: 3000000, chargeTo: 'duplicate' };
    expect(rejectedTransferCents([cashier, company, pendingCharge, duplicate])).toBe(8000000);
    expect(cashierTransferChargeCents([cashier, company, pendingCharge, duplicate])).toBe(5000000);
    expect(rejectedTransfersNeedCharge([cashier, company, duplicate])).toBe(false);
    expect(rejectedTransfersNeedCharge([pendingCharge])).toBe(true);
    expect(transferChargeLabel('cashier')).toBe('Se descuenta al cajero');
    expect(transferChargeLabel('company')).toBe('Lo asume la empresa');
    expect(transferChargeLabel('duplicate')).toBe('Duplicada, no se descuenta');
  });
});
