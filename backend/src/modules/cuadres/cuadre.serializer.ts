import type { CashClosing, CashFieldCorrection, CashSegment, CorrectionRequest, Expense } from '@prisma/client';
import { asNumber, asStringArray, parsePosEvidenceIds } from '../../shared/serialize.js';
import { parseSalesCategories } from './day-report.math.js';
import { parseTransferReviews } from './transfer-reviews.js';
import { parseDevolucionesStored } from './devoluciones.js';

function asObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

export function serializeCorrection(row: CorrectionRequest) {
  return {
    id: row.id,
    cash_id: row.cashId,
    cash_version: row.cashVersion,
    round_id: row.roundId,
    requester_id: row.requesterId,
    requester_role: row.requesterRole,
    assignee_id: row.assigneeId,
    assignee_type: row.assigneeType,
    origin: row.origin,
    reason: row.reason,
    explanation: row.explanation,
    fields: Array.isArray(row.fields) ? row.fields : [],
    previous_values: asObject(row.previousValues) ?? {},
    evidence: asStringArray(row.evidence),
    status: row.status,
    created_at: row.createdAt,
    due_at: row.dueAt,
    read_at: row.readAt,
    responded_at: row.respondedAt,
    resolved_at: row.resolvedAt,
    response_comment: row.responseComment,
    segment_id: row.segmentId ?? null,
  };
}

export function serializeFieldCorrection(row: CashFieldCorrection) {
  return {
    id: row.id,
    cash_id: row.cashId,
    cash_version: row.cashVersion,
    field: row.field,
    original_value: row.originalValue,
    corrected_value: row.correctedValue,
    actor_id: row.actorId,
    actor_role: row.actorRole,
    at: row.at,
    reason: row.reason,
    previous_evidence: asStringArray(row.previousEvidence),
    new_evidence: asStringArray(row.newEvidence),
    segment_id: row.segmentId ?? null,
  };
}

export function serializeSegment(row: CashSegment) {
  return {
    id: row.id,
    cash_id: row.cashId,
    kind: row.kind,
    sequence: row.sequence,
    time_label: row.timeLabel,
    declared_time: row.declaredTime ?? null,
    cashier: row.cashier ?? null,
    cash: asNumber(row.cashAmount) ?? 0,
    card: asNumber(row.card) ?? 0,
    transfer: asNumber(row.transfer) ?? 0,
    expenses: asNumber(row.expensesAmount) ?? 0,
    declared: asNumber(row.declared) ?? 0,
    sales: asNumber(row.sales),
    difference: asNumber(row.difference),
    notes: row.notes ?? '',
    denominations: row.denominations,
    evidence: row.evidence,
    card_evidence: row.cardEvidence == null ? null : asStringArray(row.cardEvidence),
    pos_evidence: row.posEvidence,
    transfer_evidence: row.transferEvidence == null ? null : asStringArray(row.transferEvidence),
    transfer_reviews: row.transferReviews == null ? null : parseTransferReviews(row.transferReviews, row.transferEvidence),
    notes_evidence: row.notesEvidence == null ? null : asStringArray(row.notesEvidence),
    expense_ids: row.expenseIds == null ? null : asStringArray(row.expenseIds),
    review_notes: row.reviewNotes ?? '',
    sales_evidence: row.salesEvidence,
    status: row.status,
    created_at: row.createdAt,
  };
}

export function serializeCash(
  row: CashClosing,
  extras?: {
    corrections?: CorrectionRequest[];
    fieldCorrections?: CashFieldCorrection[];
    people?: Array<{ id: string; name: string }>;
    segments?: CashSegment[];
  },
) {
  const people = extras?.people;
  const personName = (id: string | null | undefined) => (id && people ? people.find((person) => person.id === id)?.name ?? null : undefined);
  const transferIds = asStringArray(row.transferEvidence);
  const posIds = parsePosEvidenceIds(row.posEvidence);
  return {
    id: row.id,
    branch: row.branch,
    date: row.date,
    shift: row.shift,
    cashier: row.cashier,
    cashier_name: personName(row.cashier),
    reviewer_name: personName(row.reviewer),
    confirmer_name: personName(row.confirmedBy),
    opening: asNumber(row.opening) ?? 0,
    cash: asNumber(row.cashAmount) ?? 0,
    card: asNumber(row.card) ?? 0,
    transfer: asNumber(row.transfer) ?? 0,
    expenses: asNumber(row.expensesAmount) ?? 0,
    declared: asNumber(row.declared) ?? 0,
    sales: asNumber(row.sales),
    difference: asNumber(row.difference),
    calculated_difference: asNumber(row.calculatedDifference),
    status: row.status,
    notes: row.notes ?? '',
    notes_evidence: asStringArray(row.notesEvidence),
    evidence: row.evidence,
    card_evidence: asStringArray(row.cardEvidence),
    pos_evidence: posIds[0] ?? null,
    pos_evidence_extra: posIds.slice(1),
    denominations: row.denominations,
    transfer_evidence: transferIds,
    transfer_reviews: parseTransferReviews(row.transferReviews, transferIds),
    devoluciones: parseDevolucionesStored(row.devoluciones),
    expense_ids: asStringArray(row.expenseIds),
    sales_mode: row.salesMode,
    sales_categories: parseSalesCategories(row.salesCategories),
    review_notes: row.reviewNotes,
    sales_evidence: row.salesEvidence,
    reviewer: row.reviewer,
    reviewed_at: row.reviewedAt,
    treasury_notes: row.treasuryNotes,
    discount_cents: asNumber(row.discountCents),
    discount_evidence: row.discountEvidence,
    confirmed_by: row.confirmedBy,
    confirmed_at: row.confirmedAt,
    correction_reason: row.correctionReason,
    created_at: row.createdAt,
    version: row.version,
    created_by: row.createdBy ?? row.cashier,
    created_by_role: row.createdByRole ?? 'cajero',
    creation_reason: row.creationReason,
    original_snapshot: asObject(row.originalSnapshot),
    admin_correction_count: row.adminCorrectionCount,
    treasury_sales: parseSalesCategories(row.treasurySales),
    treasury_exception_reason: row.treasuryExceptionReason,
    review_return_to: row.reviewReturnTo,
    cancelled_at: row.cancelledAt,
    cancelled_by: row.cancelledBy,
    closing_kind: row.closingKind,
    day_closed_at: row.dayClosedAt ?? null,
    segments: (extras?.segments ?? []).map(serializeSegment),
    created_by_admin: Boolean(row.createdByRole && row.createdByRole !== 'cajero'),
    corrections: (extras?.corrections ?? []).map(serializeCorrection),
    field_corrections: (extras?.fieldCorrections ?? []).map(serializeFieldCorrection),
  };
}

export function serializeExpense(row: Expense) {
  return {
    id: row.id,
    branch: row.branch,
    cashier: row.cashier,
    date: row.date,
    shift: row.shift,
    amount_cents: asNumber(row.amountCents) ?? 0,
    reason: row.reason,
    merchant: row.merchant,
    evidence: row.evidence,
    cash_id: row.cashId,
    created_at: row.createdAt,
  };
}

export type SerializedCash = ReturnType<typeof serializeCash>;
export type SerializedExpense = ReturnType<typeof serializeExpense>;
export type SerializedCorrection = ReturnType<typeof serializeCorrection>;
export type SerializedFieldCorrection = ReturnType<typeof serializeFieldCorrection>;
