import { Decimal } from 'decimal.js';
import { AppError, ensure } from './errors.js';

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export function parseDecimal(
  value: unknown,
  label: string,
  places: number,
  options: { positive?: boolean } = {},
): Decimal {
  try {
    const raw = String(value ?? '')
      .trim()
      .replace(',', '.');
    const amount = new Decimal(raw);
    ensure(amount.isFinite() && amount.gte(0) && amount.lte(1_000_000_000), `${label}: valor fuera de rango.`);
    ensure(!options.positive || amount.gt(0), `${label}: debe ser mayor que cero.`);
    ensure(amount.equals(amount.toDecimalPlaces(places)), `${label}: máximo ${places} decimales.`);
    return amount;
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(`${label}: escribe un número válido.`);
  }
}

export function money(value: unknown): number {
  return parseDecimal(value, 'Valor', 2).mul(100).toNumber();
}

/**
 * Pesos enteros como los escribe un archivo de ventas: "150000", "150.000" o "150,000".
 * Devuelve null si el texto es ambiguo (decimales, separadores mezclados o mal agrupados).
 */
export function copTextToCents(value: unknown): number | null {
  const raw = String(value ?? '').trim().replace(/^\$\s*/, '');
  const grouped = /^\d{1,3}([.,])\d{3}(?:\1\d{3})*$/.test(raw);
  if (!grouped && !/^\d+$/.test(raw)) return null;
  return money(raw.replace(/[.,]/g, ''));
}

export function signedMoney(value: unknown): number {
  const raw = String(value ?? '')
    .trim()
    .replace(',', '.');
  let parsed: Decimal;
  try {
    parsed = new Decimal(raw);
  } catch {
    throw new AppError('La diferencia real debe ser un número válido.');
  }
  ensure(parsed.isFinite(), 'La diferencia real debe ser un número válido.');
  return money(parsed.abs().toString()) * (parsed.lt(0) ? -1 : 1);
}

export function centsFromQuantity(quantity: Decimal, priceCents: number): number {
  return quantity.mul(priceCents).toDecimalPlaces(0, Decimal.ROUND_HALF_UP).toNumber();
}

export function computeDeclared(
  cash: number,
  card: number,
  transfer: number,
  expenses: number,
  opening = 0,
): number {
  return cash + card + transfer + expenses - opening;
}

export function denominationTotalCents(denominations: Record<string, number>): number {
  return Object.entries(denominations).reduce((sum, [value, count]) => sum + Number(value) * 100 * count, 0);
}
