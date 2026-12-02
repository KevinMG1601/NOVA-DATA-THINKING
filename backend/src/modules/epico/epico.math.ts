import { money } from '../../shared/money.js';
import type { EpicoRow } from './epico.client.js';

/**
 * Lógica pura de ventas de Epico: convierte a centavos (convención interna) y
 * desglosa por método de pago para conciliar contra el cajero. Sin acceso a red
 * ni a base de datos, para poder probarla aislada.
 */

export interface VentasResumen {
  count: number;
  total_cents: number;
  efectivo_cents: number;
  datafono_cents: number;
  transferencia_cents: number;
  otros_cents: number;
}

export type TipoFila = 'venta' | 'anulada' | 'nota_credito';

export interface VentaDetalle {
  sale_id: string;
  fecha: string | null;
  cliente: string;
  total_cents: number;
  metodo: string;
  empleado: string;
  factura: string;
  anulada: boolean;
  tipo: TipoFila;
}

/** Clasifica la fila: venta real, factura anulada o nota crédito. */
export function tipoFila(row: Pick<EpicoRow, 'consecutivo' | 'totalPesos'>): TipoFila {
  const c = (row.consecutivo || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  if (/nota\s*credito/.test(c) || row.totalPesos < 0) return 'nota_credito';
  if (/anulad/.test(c)) return 'anulada';
  return 'venta';
}

/**
 * Una fila que NO cuenta como venta real: factura anulada o nota crédito.
 * Epico las excluye de su Total Facturado; nosotros también, para que el total
 * y el desglose por método cuadren con Epico.
 */
export function esAnulada(row: Pick<EpicoRow, 'consecutivo' | 'totalPesos'>): boolean {
  return tipoFila(row) !== 'venta';
}

/** Centavos a partir de un monto en pesos (entero o con 2 decimales). */
function centsFromPesos(pesos: number | string): number {
  return money(String(pesos));
}

type Bucket = 'efectivo' | 'datafono' | 'transferencia' | 'otros';

export function bucketFor(nombre: string): Bucket {
  const n = nombre
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, ''); // quita acentos
  if (n.includes('efectivo')) return 'efectivo';
  if (n.includes('tarjeta') || n.includes('datafono')) return 'datafono';
  if (n.includes('transferencia')) return 'transferencia';
  return 'otros';
}

/** Parsea "Efectivo 94000.00 Tarjeta Manual 10000.00" → centavos por bucket. */
export function parsePayments(raw: string): Record<Bucket, number> {
  const out: Record<Bucket, number> = { efectivo: 0, datafono: 0, transferencia: 0, otros: 0 };
  const re = /([\p{L}][\p{L}.\- ]*?)\s*(\d+\.\d{2})/gu;
  let m: RegExpExecArray | null;
  while ((m = re.exec(raw)) !== null) {
    out[bucketFor(m[1]!)] += centsFromPesos(m[2]!);
  }
  return out;
}

export function resumen(rows: EpicoRow[]): VentasResumen {
  // Excluye anuladas y notas crédito: no son ventas reales (como en Epico).
  const validas = rows.filter((r) => !esAnulada(r));
  const acc: VentasResumen = {
    count: validas.length,
    total_cents: 0,
    efectivo_cents: 0,
    datafono_cents: 0,
    transferencia_cents: 0,
    otros_cents: 0,
  };
  for (const r of validas) {
    const total = centsFromPesos(r.totalPesos);
    acc.total_cents += total;
    const pay = parsePayments(r.paymentRaw);
    const sum = pay.efectivo + pay.datafono + pay.transferencia + pay.otros;
    if (sum === 0) {
      acc.otros_cents += total; // sin método legible: no perder el valor
    } else {
      acc.efectivo_cents += pay.efectivo;
      acc.datafono_cents += pay.datafono;
      acc.transferencia_cents += pay.transferencia;
      acc.otros_cents += pay.otros;
    }
  }
  return acc;
}

/** La venta más reciente del día: monto en centavos y hora HH:mm. */
export function ultimaVenta(rows: EpicoRow[]): { total_cents: number; at: string } | null {
  let best: EpicoRow | null = null;
  for (const row of rows) {
    if (!row.fecha || esAnulada(row)) continue;
    if (!best?.fecha || row.fecha > best.fecha) best = row;
  }
  if (!best) return null;
  const clock = best.fechaTxt.match(/(\d{2}:\d{2})/)?.[1] ?? '';
  return { total_cents: centsFromPesos(best.totalPesos), at: clock };
}

export function detalle(rows: EpicoRow[]): VentaDetalle[] {
  return rows.map((r) => ({
    sale_id: r.saleId,
    fecha: r.fecha ? r.fecha.toISOString() : null,
    cliente: r.cliente,
    total_cents: centsFromPesos(r.totalPesos),
    metodo: r.paymentRaw,
    empleado: r.empleado,
    factura: r.factura,
    anulada: esAnulada(r),
    tipo: tipoFila(r),
  }));
}
