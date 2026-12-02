import { money } from '../../shared/money.js';
import { hexId } from '../../shared/dates.js';

/**
 * Devoluciones del cajero.
 *
 * El cajero las registra al armar el cuadre; son NEUTRAS: no cambian el recaudo
 * ni la diferencia. Después tesorería decide, por cada una, si "afecta" o no.
 * Una devolución que afecta SE RESTA A LA VENTA de Epico (baja la venta del
 * sistema), con lo que cambia la diferencia del cuadre.
 */
export interface Devolucion {
  id: string;
  /** Monto en centavos. */
  amount: number;
  reason: string;
  /** Decisión de tesorería: true afecta, false no afecta, null pendiente. */
  affects: boolean | null;
}

/** Parsea las devoluciones que envía el cajero (monto en COP + motivo). Neutras (affects=null). */
export function parseDevolucionesInput(value: unknown): Devolucion[] {
  if (!Array.isArray(value)) return [];
  const out: Devolucion[] = [];
  for (const item of value.slice(0, 50)) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const amount = money(r.amount);
    if (!(amount > 0)) continue;
    out.push({
      id: typeof r.id === 'string' && r.id ? r.id : hexId(),
      amount,
      reason: typeof r.reason === 'string' ? r.reason.slice(0, 300) : '',
      affects: null,
    });
  }
  return out;
}

/** Lee devoluciones ya guardadas (con su decisión de tesorería). */
export function parseDevolucionesStored(value: unknown): Devolucion[] {
  if (!Array.isArray(value)) return [];
  const out: Devolucion[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const r = item as Record<string, unknown>;
    const amount = typeof r.amount === 'number' ? r.amount : Number(r.amount);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    out.push({
      id: typeof r.id === 'string' ? r.id : hexId(),
      amount,
      reason: typeof r.reason === 'string' ? r.reason : '',
      affects: r.affects === true ? true : r.affects === false ? false : null,
    });
  }
  return out;
}

/** Suma de las devoluciones que tesorería marcó como "afecta". */
export function sumAfectan(devs: Devolucion[]): number {
  return devs.reduce((sum, d) => sum + (d.affects === true ? d.amount : 0), 0);
}

/** Venta efectiva = venta de Epico menos las devoluciones que afectan. Nunca baja de 0. */
export function ventaEfectiva(sales: number | null, devs: Devolucion[]): number | null {
  if (sales == null) return null;
  return Math.max(0, sales - sumAfectan(devs));
}
