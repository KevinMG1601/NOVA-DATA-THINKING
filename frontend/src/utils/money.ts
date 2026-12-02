/**
 * Regla única COP (pesos enteros):
 * - Los inputs de UI (`CurrencyInput`) solo guardan dígitos vía `rawCOPFromInput`.
 * - `formatCOPGrouped` añade puntos de miles solo para mostrar.
 * - `parseCOPInput` interpreta cualquier texto extrayendo dígitos (el `.` nunca es decimal).
 * - Los centavos internos de dominio siguen siendo `cents = pesos * 100` vía `centsFromCOP`.
 */
export const COP_MONEY_RULE =
  'Pesos enteros: puntos solo miles; parse = dígitos; UI = rawCOPFromInput + formatCOPGrouped.';

export function formatCOP(cents: number | null | undefined): string {
  if (cents == null || Number.isNaN(cents)) return '—';
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
    minimumFractionDigits: 0,
  }).format(cents / 100);
}

export function formatCOPGrouped(raw: string): string {
  if (!raw || raw === '-') return raw;
  const negative = raw.startsWith('-');
  const digits = raw.replace(/-/g, '');
  if (!digits) return negative ? '-' : '';
  const grouped = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 0 }).format(Number(digits));
  return negative ? `-${grouped}` : grouped;
}

export function rawCOPFromInput(value: string, allowNegative = false): string {
  const trimmed = value.trim();
  const negative = allowNegative && /[-−]/.test(trimmed);
  const digits = trimmed.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
  if (!digits) return negative ? '-' : '';
  return `${negative ? '-' : ''}${digits.slice(0, 10)}`;
}

/** Pesos enteros a partir de texto libre (misma regla que CurrencyInput). */
export function parseCOPInput(value: string, options?: { allowNegative?: boolean }): number | null {
  const trimmed = value.trim().replace(/\$/g, '').replace(/\s/g, '');
  if (!trimmed) return null;
  const negative = /^[-−]/.test(trimmed);
  if (negative && !options?.allowNegative) return null;
  const raw = rawCOPFromInput(value, options?.allowNegative ?? false);
  if (!raw || raw === '-') return null;
  const amount = Number(raw);
  if (!Number.isFinite(amount)) return null;
  return amount;
}

export function centsFromCOP(amount: number): number {
  return Math.round(amount * 100);
}
