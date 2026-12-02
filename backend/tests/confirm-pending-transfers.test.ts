import { describe, expect, it } from 'vitest';
import { AppError } from '../src/shared/errors.js';
import { TRANSFER_CLARIFICATION, TRANSFER_CONFIRMED, TRANSFER_PENDING, TRANSFER_REJECTED } from '../src/shared/types.js';
import { confirmPendingTransfers, type TransferReview } from '../src/modules/cuadres/transfer-reviews.js';

function row(evidenceId: string, status: TransferReview['status']): TransferReview {
  return { evidenceId, status, declaredCents: 150000 };
}

describe('confirmar transferencias pendientes', () => {
  it('confirma solo las pendientes y deja el resto igual', () => {
    const result = confirmPendingTransfers([
      row('a', TRANSFER_PENDING),
      row('b', TRANSFER_CONFIRMED),
      row('c', TRANSFER_REJECTED),
      row('d', TRANSFER_CLARIFICATION),
      row('e', TRANSFER_PENDING),
    ], 2, 'tesorero', '2026-11-23T14:00:00.000Z');
    expect(result.confirmed.map((item) => item.evidenceId)).toEqual(['a', 'e']);
    expect(result.reviews.find((item) => item.evidenceId === 'a')).toMatchObject({
      status: TRANSFER_CONFIRMED,
      previousStatus: TRANSFER_PENDING,
      reviewedBy: 'tesorero',
      declaredCents: 150000,
      amountCents: null,
    });
    expect(result.reviews.find((item) => item.evidenceId === 'b')?.status).toBe(TRANSFER_CONFIRMED);
    expect(result.reviews.find((item) => item.evidenceId === 'c')?.status).toBe(TRANSFER_REJECTED);
    expect(result.reviews.find((item) => item.evidenceId === 'd')?.status).toBe(TRANSFER_CLARIFICATION);
  });

  it('no cambia nada si la cantidad no coincide o no hay pendientes', () => {
    const reviews = [row('a', TRANSFER_PENDING)];
    expect(() => confirmPendingTransfers(reviews, 2, 'tesorero', '2026-11-23T14:00:00.000Z')).toThrow(AppError);
    expect(reviews[0]?.status).toBe(TRANSFER_PENDING);
    expect(() => confirmPendingTransfers([row('b', TRANSFER_REJECTED)], 1, 'tesorero', '2026-11-23T14:00:00.000Z')).toThrow(/no hay transferencias pendientes/i);
  });
});
