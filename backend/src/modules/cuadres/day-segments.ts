export interface SegmentMoney {
  cash: number;
  card: number;
  transfer: number;
  expenses: number;
  declared: number;
  sales: number | null;
}

/** El comprobante del día, si ningún arqueo guardó su lista, pertenece al primero. */
export function segmentOwningTransfer<T extends { transferEvidence?: unknown }>(
  segments: T[],
  evidenceId: string,
  parentIds: string[],
): T | null {
  const lists = segments.map((row) => Array.isArray(row.transferEvidence) ? row.transferEvidence.filter((id): id is string => typeof id === 'string') : null);
  const explicit = lists.findIndex((ids) => ids?.includes(evidenceId));
  if (explicit >= 0) return segments[explicit] ?? null;
  if (lists.every((ids) => ids == null) && parentIds.includes(evidenceId)) return segments[0] ?? null;
  return null;
}

export function sumSegments(rows: SegmentMoney[]): SegmentMoney {
  const salesKnown = rows.length > 0 && rows.every((row) => row.sales != null);
  return {
    cash: rows.reduce((sum, row) => sum + row.cash, 0),
    card: rows.reduce((sum, row) => sum + row.card, 0),
    transfer: rows.reduce((sum, row) => sum + row.transfer, 0),
    expenses: rows.reduce((sum, row) => sum + row.expenses, 0),
    declared: rows.reduce((sum, row) => sum + row.declared, 0),
    sales: salesKnown ? rows.reduce((sum, row) => sum + (row.sales ?? 0), 0) : null,
  };
}
