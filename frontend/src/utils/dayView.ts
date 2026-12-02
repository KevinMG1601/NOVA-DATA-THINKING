import type { CashClosing, CashDaySegment } from '@/types';

export type DayView = 'resumen' | (string & {});

/** Fotos guardadas en el arqueo. Si no tiene lista propia, las del día solo pertenecen al primero. */
export function evidenceForArqueo(
  index: number,
  own: string[] | null | undefined,
  siblings: Array<string[] | null | undefined>,
  day: string[] | null | undefined,
): string[] {
  if (own != null) return own;
  const claimed = new Set(siblings.flatMap((ids) => ids ?? []));
  const shared = day ?? [];
  if (claimed.size === 0) return index === 0 ? shared : [];
  return shared.filter((id) => id && !claimed.has(id));
}

function posIds(raw: string | null | undefined): string[] {
  if (!raw) return [];
  if (!raw.startsWith('[')) return [raw];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string' && Boolean(id)) : [];
  } catch {
    return [raw];
  }
}

/** El arqueo con la forma de un cuadre: mismo id y versión del día, valores y fotos del arqueo. */
export function segmentAsCash(cash: CashClosing, segment: CashDaySegment | null | undefined): CashClosing {
  if (!segment) return cash;
  const pos = posIds(segment.pos_evidence);
  return {
    ...cash,
    cash: segment.cash,
    card: segment.card,
    transfer: segment.transfer,
    expenses: segment.expenses,
    declared: segment.declared,
    sales: segment.sales,
    difference: segment.difference ?? null,
    notes: segment.notes ?? '',
    notes_evidence: segment.notes_evidence ?? [],
    denominations: segment.denominations ?? null,
    evidence: segment.evidence ?? null,
    card_evidence: segment.card_evidence ?? [],
    pos_evidence: pos[0] ?? null,
    pos_evidence_extra: pos.slice(1),
    transfer_evidence: segment.transfer_evidence ?? [],
    transfer_reviews: segment.transfer_reviews ?? [],
    review_notes: segment.review_notes ?? '',
    sales_evidence: segment.sales_evidence ?? null,
  };
}

export function pieceLabel(index: number, total: number): string {
  if (total > 1 && index === total - 1) return 'Cierre de caja';
  return total > 1 ? `Arqueo ${index + 1}` : 'Arqueo';
}

export function formatClock12(value: string): string {
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return value;
  const hour24 = Number(match[1]);
  if (hour24 > 23) return value;
  const suffix = hour24 >= 12 ? 'p. m.' : 'a. m.';
  const hour = hour24 % 12 || 12;
  return `${hour}:${match[2]} ${suffix}`;
}

export function arqueoTimeCaption(index: number, times: string[]): string {
  const end = times[index] || '';
  if (!end) return '';
  if (index <= 0) return formatClock12(end);
  const start = times[index - 1] || times[0] || '';
  if (!start) return formatClock12(end);
  return `Empieza a las ${formatClock12(start)} y termina a las ${formatClock12(end)}`;
}

export function orderedArqueos<T extends { id: string; kind: string; sequence?: number; created_at?: string }>(segments: T[]): T[] {
  return [...segments].sort((left, right) => (left.sequence ?? 0) - (right.sequence ?? 0) || (left.created_at ?? '').localeCompare(right.created_at ?? ''));
}

/** Descuadre del arqueo: lo declarado menos la venta. Sin venta, sigue pendiente. */
export function segmentGap(sales: number | null | undefined, declared: number): number | null {
  if (sales == null) return null;
  return declared - sales;
}

/** Un cierre por día por cajero y sede; los cuadres de jornada (legacy) se muestran todos. */
export function oneCashPerDay<T extends { id: string; branch: string; date: string; cashier: string; closing_kind?: string; created_at: string }>(rows: T[]): T[] {
  const chosen = new Map<string, T>();
  for (const row of rows) {
    if (row.closing_kind !== 'day') continue;
    const key = `${row.branch}|${row.date}|${row.cashier}`;
    const current = chosen.get(key);
    if (!current || row.created_at > current.created_at) chosen.set(key, row);
  }
  const kept = new Set([...chosen.values()].map((row) => row.id));
  return rows.filter((row) => row.closing_kind !== 'day' || kept.has(row.id));
}
