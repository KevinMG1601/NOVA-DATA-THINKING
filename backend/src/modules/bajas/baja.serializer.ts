import type { Loss, Product } from '@prisma/client';
import { asNumber } from '../../shared/serialize.js';

export function serializeLoss(row: Loss) {
  return {
    id: row.id,
    branch: row.branch,
    date: row.date,
    product: row.product,
    product_name: row.productName,
    unit: row.unit,
    quantity: row.quantity,
    price_cents: asNumber(row.priceCents) ?? 0,
    total_cents: asNumber(row.totalCents) ?? 0,
    responsibles: row.responsibles,
    reason: row.reason,
    evidence: row.evidence,
    status: row.status,
    payroll_status: row.payrollStatus,
    created_by: row.createdBy,
    created_at: row.createdAt,
    review_notes: row.reviewNotes,
    reviewer: row.reviewer,
    reviewed_at: row.reviewedAt,
    allocations: row.allocations,
    authorization_reference: row.authorizationReference,
    authorization_evidence: row.authorizationEvidence,
    authorized_by: row.authorizedBy,
    authorized_at: row.authorizedAt,
  };
}

export function serializeProduct(row: Product) {
  return {
    id: row.id,
    name: row.name,
    unit: row.unit,
    price_cents: asNumber(row.priceCents) ?? 0,
    price_unit_cents: asNumber(row.priceUnitCents),
    price_kg_cents: asNumber(row.priceKgCents),
    active: row.active,
  };
}

export type SerializedLoss = ReturnType<typeof serializeLoss>;
