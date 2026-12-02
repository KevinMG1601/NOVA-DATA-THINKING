import { asStringArray, parsePosEvidenceIds } from '../../shared/serialize.js';

export function cashEvidenceIds(row: {
  evidence?: string | null;
  salesEvidence?: string | null;
  discountEvidence?: string | null;
  posEvidence?: string | null;
  cardEvidence?: unknown;
  transferEvidence?: unknown;
  notesEvidence?: unknown;
  sales_evidence?: string | null;
  discount_evidence?: string | null;
  pos_evidence?: string | null;
  pos_evidence_extra?: unknown;
  card_evidence?: unknown;
  transfer_evidence?: unknown;
  notes_evidence?: unknown;
}): string[] {
  return [
    row.evidence,
    row.salesEvidence ?? row.sales_evidence,
    row.discountEvidence ?? row.discount_evidence,
    ...parsePosEvidenceIds(row.posEvidence ?? row.pos_evidence),
    ...asStringArray(row.pos_evidence_extra),
    ...asStringArray(row.cardEvidence ?? row.card_evidence),
    ...asStringArray(row.transferEvidence ?? row.transfer_evidence),
    ...asStringArray(row.notesEvidence ?? row.notes_evidence),
  ].filter((id): id is string => Boolean(id));
}

export function recordEvidenceIds(item: Record<string, unknown>): string[] {
  return [
    ...cashEvidenceIds(item),
    typeof item.authorization_evidence === 'string' ? item.authorization_evidence : null,
    typeof item.authorizationEvidence === 'string' ? item.authorizationEvidence : null,
  ].filter((id): id is string => Boolean(id));
}
