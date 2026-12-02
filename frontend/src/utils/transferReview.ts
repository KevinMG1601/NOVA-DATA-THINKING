export const TRANSFER_PENDING = 'Pendiente';
export const TRANSFER_CONFIRMED = 'Confirmada en banco';
export const TRANSFER_NOT_FOUND = 'No encontrada';
export const TRANSFER_REJECTED = 'Rechazada';
export const TRANSFER_CLARIFICATION = 'Requiere aclaración';
export const TRANSFER_CHARGE_CASHIER = 'cashier';
export const TRANSFER_CHARGE_COMPANY = 'company';
export const TRANSFER_CHARGE_DUPLICATE = 'duplicate';

export type TransferReviewTone = 'confirmed' | 'rejected' | 'pending' | 'warn';
export type TransferChargeTo = typeof TRANSFER_CHARGE_CASHIER | typeof TRANSFER_CHARGE_COMPANY | typeof TRANSFER_CHARGE_DUPLICATE;

export function transferReviewTone(status: string): TransferReviewTone {
  if (status === TRANSFER_CONFIRMED) return 'confirmed';
  if (status === TRANSFER_REJECTED) return 'rejected';
  if (status === TRANSFER_PENDING) return 'pending';
  return 'warn';
}

export function transferGalleryTone(status: string): 'ok' | 'danger' | 'pending' | 'warn' {
  const tone = transferReviewTone(status);
  if (tone === 'confirmed') return 'ok';
  if (tone === 'rejected') return 'danger';
  return tone;
}

export function transferCommentRequired(status: string): boolean {
  return status === TRANSFER_REJECTED;
}

export function transferStatusBadge(status: string): string {
  if (status === TRANSFER_CONFIRMED) return 'Confirmada';
  if (status === TRANSFER_REJECTED) return 'Rechazada';
  if (status === TRANSFER_PENDING) return 'Pendiente';
  return status;
}

export function transferChargeLabel(chargeTo?: string | null): string {
  if (chargeTo === TRANSFER_CHARGE_CASHIER) return 'Se descuenta al cajero';
  if (chargeTo === TRANSFER_CHARGE_COMPANY) return 'Lo asume la empresa';
  if (chargeTo === TRANSFER_CHARGE_DUPLICATE) return 'Duplicada, no se descuenta';
  return 'Falta definir el cargo';
}

export function transferPhotoLabel(index: number, row: { status: string; amountCents?: number | null; declaredCents?: number | null; label?: string | null }, format: (cents: number | null | undefined) => string): string {
  const parts = [`Transferencia ${index + 1}`];
  if (row.label === 'decoracion') parts.push('Decoración');
  const cents = row.status === TRANSFER_REJECTED && row.amountCents ? row.amountCents : row.declaredCents;
  if (cents) parts.push(format(cents));
  return parts.join(' · ');
}

export function nextPendingTransferIndex(reviews: Array<{ status: string }>, fromIndex: number): number | null {
  if (!reviews.length) return null;
  for (let step = 1; step <= reviews.length; step += 1) {
    const index = (fromIndex + step) % reviews.length;
    if (reviews[index]?.status === TRANSFER_PENDING) return index;
  }
  return null;
}

export function rejectedTransferCents(reviews: Array<{ status: string; chargeTo?: string | null; amountCents?: number | null }>): number {
  return reviews
    .filter((row) => row.status === TRANSFER_REJECTED && row.chargeTo !== TRANSFER_CHARGE_DUPLICATE)
    .reduce((sum, row) => sum + (row.amountCents || 0), 0);
}

export function cashierTransferChargeCents(reviews: Array<{ status: string; chargeTo?: string | null; amountCents?: number | null }>): number {
  return reviews
    .filter((row) => row.status === TRANSFER_REJECTED && row.chargeTo === TRANSFER_CHARGE_CASHIER)
    .reduce((sum, row) => sum + (row.amountCents || 0), 0);
}

export function companyTransferAssumeCents(reviews: Array<{ status: string; chargeTo?: string | null; amountCents?: number | null }>): number {
  return reviews
    .filter((row) => row.status === TRANSFER_REJECTED && row.chargeTo === TRANSFER_CHARGE_COMPANY)
    .reduce((sum, row) => sum + (row.amountCents || 0), 0);
}

export function rejectedTransfersNeedCharge(reviews: Array<{ status: string; chargeTo?: string | null }>): boolean {
  return reviews.some((row) => (
    row.status === TRANSFER_REJECTED
    && row.chargeTo !== TRANSFER_CHARGE_CASHIER
    && row.chargeTo !== TRANSFER_CHARGE_COMPANY
    && row.chargeTo !== TRANSFER_CHARGE_DUPLICATE
  ));
}
