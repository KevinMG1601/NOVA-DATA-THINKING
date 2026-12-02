import mysql from 'mysql2/promise';
import { AppError } from '../../shared/errors.js';
import type { EpicoSede } from './epico.config.js';
import type { EpicoRow } from './epico.client.js';

/**
 * Conector directo al MySQL local de una sede (por túnel SSH: el PC de la sede
 * reenvía su 3306 a un puerto del VPS, y el backend conecta a 127.0.0.1:<puerto>).
 * Evita el login web y el reCAPTCHA. Devuelve EpicoRow[] con la misma forma que
 * el cliente web, para reutilizar resumen()/esAnulada()/detalle().
 *
 * SUPOSICIONES A CONFIRMAR CONTRA LA BASE REAL (marcadas abajo). Para ajustarlas,
 * corre en el MySQL de la sede:
 *   SHOW COLUMNS FROM epico_sales_payments;   -- confirmar columnas de pago
 *   SHOW COLUMNS FROM epico_consecutive;      -- confirmar id/nombre
 *   SELECT DISTINCT sale_status FROM epico_sales;            -- ver estados
 *   SELECT sale_status, sale_type, invoice_number, consecutive_id
 *     FROM epico_sales ORDER BY sale_time DESC LIMIT 20;     -- ver una anulada/nota crédito
 */

// --- Suposiciones de esquema (ajustar con los SHOW COLUMNS de arriba) ---
const T_SALES = 'epico_sales';
const T_PAYMENTS = 'epico_sales_payments';
const T_CONSECUTIVE = 'epico_consecutive';
const COL_PAY_SALE = 'sale_id';        // FK a epico_sales.sale_id en pagos
const COL_PAY_TYPE = 'payment_type';   // nombre del medio de pago
const COL_PAY_AMOUNT = 'payment_amount'; // monto del pago (pesos)
const COL_CONS_ID = 'consecutive_id';  // PK de epico_consecutive
const COL_CONS_NAME = 'name';          // nombre del consecutivo (p. ej. "Electronica 1", "Nota Credito 1")
/** Estados de sale_status que cuentan como ANULADA. Vacío = no excluir por estado (confirmar el código). */
const ANULLED_SALE_STATUS: number[] = [];
// -----------------------------------------------------------------------

interface SaleRow {
  sale_id: string;
  sale_time: Date | string;
  invoice_number: string | null;
  sale_status: number | null;
  consecutive_name: string | null;
  payment_type: string | null;
  payment_amount: number | string | null;
}

function toDate(value: Date | string): Date | null {
  if (value instanceof Date) return value;
  const d = new Date(String(value).replace(' ', 'T'));
  return Number.isNaN(d.getTime()) ? null : d;
}

function fmtMysqlDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
}

/** Ventas entre dos instantes, leídas directo del MySQL de la sede. */
export async function ventasMysqlEntre(sede: EpicoSede, desde: Date, hasta: Date): Promise<EpicoRow[]> {
  if (!sede.mysqlHost || !sede.mysqlDatabase) {
    throw new AppError(`La sede "${sede.nombre}" no tiene configurado host/base de MySQL.`, 409, 'EPICO_MYSQL_NOT_CONFIGURED');
  }
  let conn: mysql.Connection | null = null;
  try {
    conn = await mysql.createConnection({
      host: sede.mysqlHost,
      port: sede.mysqlPort ?? 3306,
      user: sede.username,
      password: sede.password,
      database: sede.mysqlDatabase,
      connectTimeout: 8000,
      dateStrings: false,
    });
    const sql = `
      SELECT s.sale_id, s.sale_time, s.invoice_number, s.sale_status,
             c.${COL_CONS_NAME} AS consecutive_name,
             p.${COL_PAY_TYPE} AS payment_type, p.${COL_PAY_AMOUNT} AS payment_amount
      FROM \`${T_SALES}\` s
      LEFT JOIN \`${T_CONSECUTIVE}\` c ON c.${COL_CONS_ID} = s.consecutive_id
      LEFT JOIN \`${T_PAYMENTS}\` p ON p.${COL_PAY_SALE} = s.sale_id
      WHERE s.sale_time BETWEEN ? AND ?
      ORDER BY s.sale_time ASC`;
    const [rows] = await conn.query(sql, [fmtMysqlDate(desde), fmtMysqlDate(hasta)]);
    return groupSales(rows as SaleRow[]);
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'Error de MySQL';
    throw new AppError(`No se pudo leer el MySQL de "${sede.nombre}": ${msg}`, 502, 'EPICO_MYSQL_ERROR');
  } finally {
    if (conn) await conn.end().catch(() => {});
  }
}

/** Agrupa las filas (una por pago) en una venta por sale_id, armando paymentRaw y total. */
function groupSales(rows: SaleRow[]): EpicoRow[] {
  const bySale = new Map<string, { base: SaleRow; pagos: Array<{ type: string; amount: number }> }>();
  for (const r of rows) {
    let entry = bySale.get(r.sale_id);
    if (!entry) { entry = { base: r, pagos: [] }; bySale.set(r.sale_id, entry); }
    if (r.payment_type != null) {
      const amount = typeof r.payment_amount === 'number' ? r.payment_amount : Number(r.payment_amount);
      if (Number.isFinite(amount)) entry.pagos.push({ type: String(r.payment_type), amount });
    }
  }

  const out: EpicoRow[] = [];
  for (const { base, pagos } of bySale.values()) {
    const anulada = base.sale_status != null && ANULLED_SALE_STATUS.includes(Number(base.sale_status));
    const consecutivo = `${base.consecutive_name ?? ''}${anulada ? ' ANULADA' : ''}`.trim();
    const totalPesos = pagos.reduce((s, p) => s + p.amount, 0);
    // paymentRaw con el mismo formato que la web ("Efectivo 94000.00 Tarjeta Manual 10000.00")
    const paymentRaw = pagos.map((p) => `${p.type} ${p.amount.toFixed(2)}`).join(' ');
    const fecha = toDate(base.sale_time);
    out.push({
      saleId: base.sale_id,
      fecha,
      fechaTxt: fecha
        ? `${String(fecha.getDate()).padStart(2, '0')}/${String(fecha.getMonth() + 1).padStart(2, '0')}/${fecha.getFullYear()} ${String(fecha.getHours()).padStart(2, '0')}:${String(fecha.getMinutes()).padStart(2, '0')}:${String(fecha.getSeconds()).padStart(2, '0')}`
        : '',
      cliente: '',
      totalPesos,
      paymentRaw,
      empleado: '',
      consecutivo,
      mesa: '',
      factura: base.invoice_number ?? '',
      cufe: '',
    });
  }
  return out;
}
