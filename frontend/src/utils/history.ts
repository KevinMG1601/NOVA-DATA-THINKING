import { collectedCents } from './difference';

export function dailyTotals(
  rows: Array<{
    date: string;
    branch: string;
    sales?: number | null;
    declared?: number | null;
    transfer_reviews?: Array<{ status: string; amountCents?: number | null }> | null;
  }>,
  days: string[],
  branch: string,
  field: 'sales' | 'declared' = 'sales',
): number[] {
  return days.map((date) =>
    rows
      .filter((row) => row.date === date && (!branch || row.branch === branch))
      .reduce((sum, row) => {
        if (field === 'sales') return sum + (row.sales || 0);
        return sum + collectedCents({ declared: row.declared || 0, transfer_reviews: row.transfer_reviews });
      }, 0),
  );
}

export function smoothPath(points: Array<{ x: number; y: number }>): string {
  const first = points[0];
  if (!first) return '';
  if (points.length === 1) return `M ${first.x} ${first.y}`;
  let path = `M ${first.x} ${first.y}`;
  for (let index = 0; index < points.length - 1; index += 1) {
    const previous = points[index === 0 ? index : index - 1];
    const current = points[index];
    const next = points[index + 1];
    const after = points[index + 2] ?? next;
    if (!previous || !current || !next || !after) continue;
    const control1x = current.x + (next.x - previous.x) / 6;
    const control1y = current.y + (next.y - previous.y) / 6;
    const control2x = next.x - (after.x - current.x) / 6;
    const control2y = next.y - (after.y - current.y) / 6;
    path += ` C ${control1x} ${control1y}, ${control2x} ${control2y}, ${next.x} ${next.y}`;
  }
  return path;
}
