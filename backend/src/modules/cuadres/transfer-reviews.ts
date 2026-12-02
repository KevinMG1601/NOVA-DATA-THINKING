import { moneyOrZero } from './cash-input.js';
import { ensure } from '../../shared/errors.js';
import { money } from '../../shared/money.js';
import {
  TRANSFER_CLARIFICATION,
  TRANSFER_CONFIRMED,
  TRANSFER_PENDING,
  TRANSFER_REJECTED,
  TRANSFER_STATUSES,
  type TransferStatus,
} from '../../shared/types.js';
import { asStringArray } from '../../shared/serialize.js';

export const TRANSFER_LABEL_DECORACION = 'decoracion';

export const TRANSFER_CHARGE_CASHIER = 'cashier';
export const TRANSFER_CHARGE_COMPANY = 'company';
export const TRANSFER_CHARGE_DUPLICATE = 'duplicate';
export const TRANSFER_CHARGE_TO = [TRANSFER_CHARGE_CASHIER, TRANSFER_CHARGE_COMPANY, TRANSFER_CHARGE_DUPLICATE] as const;
export type TransferChargeTo = (typeof TRANSFER_CHARGE_TO)[number];

export interface TransferReview {
  evidenceId: string;
  amountCents?: number | null;
  declaredCents?: number | null;
  label?: string | null;
  reference?: string | null;
  date?: string | null;
  status: TransferStatus;
  comment?: string | null;
  chargeTo?: TransferChargeTo | null;
  reviewedBy?: string | null;
  reviewedAt?: string | null;
  previousStatus?: string | null;
  bankReference?: string | null;
}

function parseChargeTo(value: unknown): TransferChargeTo | null {
  return typeof value === 'string' && (TRANSFER_CHARGE_TO as readonly string[]).includes(value)
    ? value as TransferChargeTo
    : null;
}

export function parseTransferReviews(value: unknown, evidenceIds: unknown): TransferReview[] {
  const ids = asStringArray(evidenceIds);
  const fromJson = Array.isArray(value)
    ? value.flatMap((item) => {
      if (!item || typeof item !== 'object') return [];
      const row = item as Record<string, unknown>;
      const evidenceId = typeof row.evidenceId === 'string' ? row.evidenceId : typeof row.id === 'string' ? row.id : '';
      if (!evidenceId) return [];
      const status = typeof row.status === 'string' && (TRANSFER_STATUSES as readonly string[]).includes(row.status)
        ? row.status as TransferStatus
        : TRANSFER_PENDING;
      return [{
        evidenceId,
        amountCents: typeof row.amountCents === 'number' ? row.amountCents : null,
        declaredCents: typeof row.declaredCents === 'number' ? row.declaredCents : null,
        label: row.label === TRANSFER_LABEL_DECORACION ? TRANSFER_LABEL_DECORACION : null,
        reference: typeof row.reference === 'string' ? row.reference : null,
        date: typeof row.date === 'string' ? row.date : null,
        status,
        comment: typeof row.comment === 'string' ? row.comment : null,
        chargeTo: parseChargeTo(row.chargeTo ?? row.charge_to),
        reviewedBy: typeof row.reviewedBy === 'string' ? row.reviewedBy : null,
        reviewedAt: typeof row.reviewedAt === 'string' ? row.reviewedAt : null,
        previousStatus: typeof row.previousStatus === 'string' ? row.previousStatus : null,
        bankReference: typeof row.bankReference === 'string' ? row.bankReference : null,
      } satisfies TransferReview];
    })
    : [];
  const byId = new Map(fromJson.map((row) => [row.evidenceId, row]));
  return ids.map((id) => byId.get(id) ?? {
    evidenceId: id,
    status: TRANSFER_PENDING,
  });
}

export function buildCashierTransferReviews(
  ids: string[],
  data: Record<string, unknown>,
  options: { requireAmounts: boolean },
): { totalCents: number | null; reviews: TransferReview[] } {
  const uniqueIds = [...new Set(ids.filter((id) => Boolean(id)))];
  if (!Array.isArray(data.transfer_items)) {
    ensure(!options.requireAmounts || uniqueIds.length === 0, 'Escribe el valor de cada transferencia.');
    return {
      totalCents: null,
      reviews: uniqueIds.map((evidenceId) => ({ evidenceId, status: TRANSFER_PENDING })),
    };
  }
  const byId = new Map<string, { amountCents: number; label: string | null }>();
  for (const item of data.transfer_items) {
    if (!item || typeof item !== 'object') continue;
    const row = item as Record<string, unknown>;
    const evidenceId = typeof row.id === 'string' ? row.id : typeof row.evidenceId === 'string' ? row.evidenceId : '';
    if (!evidenceId || !uniqueIds.includes(evidenceId)) continue;
    byId.set(evidenceId, {
      amountCents: moneyOrZero(row.amount),
      label: row.label === TRANSFER_LABEL_DECORACION ? TRANSFER_LABEL_DECORACION : null,
    });
  }
  if (options.requireAmounts) {
    ensure(uniqueIds.every((id) => (byId.get(id)?.amountCents ?? 0) > 0), 'Escribe el valor de cada transferencia.');
  }
  const reviews: TransferReview[] = uniqueIds.map((evidenceId) => ({
    evidenceId,
    status: TRANSFER_PENDING,
    declaredCents: byId.get(evidenceId)?.amountCents ?? null,
    label: byId.get(evidenceId)?.label ?? null,
  }));
  const totalCents = uniqueIds.reduce((sum, id) => sum + (byId.get(id)?.amountCents ?? 0), 0);
  return { totalCents, reviews };
}

export function pendingTransferCount(reviews: TransferReview[]): number {
  return reviews.filter((row) => row.status === TRANSFER_PENDING || row.status === TRANSFER_CLARIFICATION).length;
}

export function reviewedTransferCount(reviews: TransferReview[]): number {
  return reviews.filter((row) => row.status !== TRANSFER_PENDING).length;
}

export function transferCommentRequired(status: string): boolean {
  return status === TRANSFER_REJECTED;
}

export interface AppliedTransferReview {
  reviews: TransferReview[];
  previousStatus: TransferStatus;
  status: TransferStatus;
  comment: string;
  /** Cambio del valor de la transferencia cuando Tesorería corrige el monto (centavos). */
  transferDelta: number;
}

/** Aplica la revisión de Tesorería a un comprobante de la lista. No toca la base de datos. */
export function applyTransferReview(
  reviews: TransferReview[],
  evidenceId: string,
  data: Record<string, unknown>,
  actorId: string,
  at: string,
): AppliedTransferReview {
  const current = reviews.find((row) => row.evidenceId === evidenceId);
  ensure(current, 'Comprobante no encontrado.', 404);
  const status = String(data.status ?? '');
  ensure((TRANSFER_STATUSES as readonly string[]).includes(status), 'Estado de transferencia inválido.');
  const comment = typeof data.comment === 'string' ? data.comment.trim().slice(0, 1000) : '';
  if (transferCommentRequired(status)) {
    ensure(comment.length > 0, 'El comentario es obligatorio para rechazar el comprobante.');
  }
  let amountCents = current.amountCents ?? null;
  let declaredCents = current.declaredCents ?? null;
  let chargeTo: TransferChargeTo | null = null;
  let transferDelta = 0;
  const correctingValue = status === TRANSFER_CONFIRMED && data.amount != null && String(data.amount).trim() !== '';
  if (status === TRANSFER_REJECTED) {
    ensure(data.amount != null && String(data.amount).trim() !== '', 'Indica el valor de la transferencia rechazada.');
    amountCents = money(data.amount);
    ensure(amountCents > 0, 'Indica el valor de la transferencia rechazada.');
    const rawCharge = String(data.charge_to ?? data.chargeTo ?? '');
    ensure((TRANSFER_CHARGE_TO as readonly string[]).includes(rawCharge), 'Indica si fue culpa del cajero, lo asume la empresa o es una transferencia duplicada.');
    chargeTo = rawCharge as TransferChargeTo;
  } else if (correctingValue) {
    const corrected = money(data.amount);
    ensure(corrected > 0, 'Indica el valor corregido de la transferencia.');
    const previous = current.declaredCents ?? current.amountCents ?? 0;
    transferDelta = corrected - previous;
    declaredCents = corrected;
    amountCents = null;
  } else {
    amountCents = null;
  }
  const updated = reviews.map((row) => row.evidenceId === evidenceId ? {
    ...row,
    previousStatus: row.status,
    status: status as TransferStatus,
    comment: transferCommentRequired(status) || correctingValue ? comment : '',
    amountCents,
    declaredCents,
    chargeTo,
    reviewedBy: actorId,
    reviewedAt: at,
    bankReference: typeof data.bank_reference === 'string' ? data.bank_reference.slice(0, 120) : row.bankReference ?? null,
  } : row);
  return { reviews: updated, previousStatus: current.status, status: status as TransferStatus, comment, transferDelta };
}

export function rejectedTransferCents(reviews: TransferReview[]): number {
  return reviews
    .filter((row) => row.status === TRANSFER_REJECTED && row.chargeTo !== TRANSFER_CHARGE_DUPLICATE)
    .reduce((sum, row) => sum + (row.amountCents || 0), 0);
}

export function cashierTransferChargeCents(reviews: TransferReview[]): number {
  return reviews
    .filter((row) => row.status === TRANSFER_REJECTED && row.chargeTo === TRANSFER_CHARGE_CASHIER)
    .reduce((sum, row) => sum + (row.amountCents || 0), 0);
}

export function companyTransferAssumeCents(reviews: TransferReview[]): number {
  return reviews
    .filter((row) => row.status === TRANSFER_REJECTED && row.chargeTo === TRANSFER_CHARGE_COMPANY)
    .reduce((sum, row) => sum + (row.amountCents || 0), 0);
}

export function transferAfterRemovingPhoto(transferCents: number, photoCents: number | null | undefined): number {
  if (photoCents == null || !Number.isFinite(photoCents) || photoCents <= 0) return transferCents;
  return Math.max(0, transferCents - photoCents);
}

export function rejectedTransfersNeedCharge(reviews: TransferReview[]): boolean {
  return reviews.some((row) => row.status === TRANSFER_REJECTED && !parseChargeTo(row.chargeTo));
}

export interface ConfirmedTransfer {
  evidenceId: string;
  previousStatus: string;
  newStatus: string;
}

/** Confirma en bloque solo las filas Pendiente. Si la cantidad no coincide, no cambia ninguna. */
export function confirmPendingTransfers(
  reviews: TransferReview[],
  expected: number,
  actorId: string,
  at: string,
): { reviews: TransferReview[]; confirmed: ConfirmedTransfer[] } {
  const pending = reviews.filter((row) => row.status === TRANSFER_PENDING);
  ensure(pending.length > 0, 'No hay transferencias pendientes.', 409, 'CONFLICT');
  ensure(pending.length === expected, 'La cantidad de transferencias pendientes cambió. Vuelve a confirmar.', 409, 'CONFLICT');
  const ids = new Set(pending.map((row) => row.evidenceId));
  const confirmed = pending.map((row) => ({
    evidenceId: row.evidenceId,
    previousStatus: row.status,
    newStatus: TRANSFER_CONFIRMED,
  }));
  return {
    confirmed,
    reviews: reviews.map((row) => ids.has(row.evidenceId) ? {
      ...row,
      previousStatus: row.status,
      status: TRANSFER_CONFIRMED,
      comment: '',
      amountCents: null,
      declaredCents: row.declaredCents ?? null,
      chargeTo: null,
      reviewedBy: actorId,
      reviewedAt: at,
    } : row),
  };
}
