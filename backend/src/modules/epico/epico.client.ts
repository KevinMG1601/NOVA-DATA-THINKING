import { AppError } from '../../shared/errors.js';
import type { EpicoSede } from './epico.config.js';

/**
 * Cliente HTTP de bajo nivel contra el POS Epico (endpoint /sales/search).
 *
 * Epico autentica con la cookie de sesión `epico_session` (dura ~2h). Aquí se
 * hace login con el usuario real de la sede y se cachea la cookie en memoria
 * para no reloguear en cada consulta del dashboard.
 *
 * Los campos de /sales/search vienen como HTML de tabla (DataTables); se limpian
 * y se extrae el sale_id real del atributo data-sale_id.
 */

export interface EpicoRow {
  saleId: string;
  /** Fecha/hora local de la venta (zona del POS). */
  fecha: Date | null;
  fechaTxt: string;
  cliente: string;
  /** Total de la venta en pesos (entero). */
  totalPesos: number;
  /** Texto crudo del método de pago, p. ej. "Efectivo 94000.00 Tarjeta Manual 10000.00". */
  paymentRaw: string;
  empleado: string;
  consecutivo: string;
  mesa: string;
  factura: string;
  cufe: string;
}

interface CookieCacheEntry {
  cookie: string;
  expiresAt: number;
}

const cookieCache = new Map<string, CookieCacheEntry>();
const COOKIE_TTL_MS = 100 * 60 * 1000; // 100 min (la cookie real dura 120)
const PAGE_LIMIT = 500;
const MAX_PAGES = 400; // tope de seguridad

function limpiar(value: unknown): string {
  if (value == null) return '';
  return String(value)
    .replace(/<[^>]+>/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Pesos enteros desde el texto de Epico. El punto o la coma de los centavos no se pegan al entero. */
function pesosFromText(value: unknown): number {
  const token = limpiar(value).match(/-?\d[\d.,]*/)?.[0];
  if (!token) return 0;
  const negative = token.startsWith('-');
  const body = negative ? token.slice(1) : token;
  let normalized: string;
  if (/^\d{1,3}(\.\d{3})+(,\d{1,2})?$/.test(body)) normalized = body.replaceAll('.', '').replace(',', '.');
  else if (/^\d{1,3}(,\d{3})+(\.\d{1,2})?$/.test(body)) normalized = body.replaceAll(',', '');
  else if (/^\d+,\d{1,2}$/.test(body)) normalized = body.replace(',', '.');
  else if (/^\d+\.\d{1,2}$/.test(body)) normalized = body;
  else normalized = body.replace(/[.,]/g, '');
  const pesos = Number(normalized);
  if (!Number.isFinite(pesos)) return 0;
  const rounded = Math.round(Math.abs(pesos));
  return negative ? -rounded : rounded;
}

function sacarSaleId(value: unknown): string {
  const m = String(value).match(/data-sale_id="(\d+)"/);
  return m ? m[1]! : limpiar(value);
}

/** "23/11/2026 21:45:13" (zona del POS) → Date. */
function parseFecha(value: unknown): Date | null {
  const m = limpiar(value).match(/(\d{2})\/(\d{2})\/(\d{4})\s+(\d{2}):(\d{2}):(\d{2})/);
  if (!m) return null;
  const [, d, mo, y, h, mi, s] = m;
  return new Date(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi), Number(s));
}

function isoDay(date: Date): string {
  const y = date.getFullYear();
  const mo = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${mo}-${d}`;
}

async function login(sede: EpicoSede): Promise<string> {
  const cached = cookieCache.get(sede.branchId);
  if (cached && cached.expiresAt > Date.now()) return cached.cookie;

  const body = new URLSearchParams({ username: sede.username, password: sede.password });
  const res = await fetch(`${sede.baseUrl}/login`, {
    method: 'POST',
    headers: { 'X-Requested-With': 'XMLHttpRequest' },
    body,
    redirect: 'manual',
  });
  const setCookies = res.headers.getSetCookie?.() ?? [];
  const match = setCookies.map((c) => c.match(/epico_session=([^;]+)/)).find(Boolean);
  if (!match) {
    throw new AppError(`No se pudo iniciar sesión en Epico (${sede.nombre}).`, 502, 'EPICO_LOGIN_FAILED');
  }
  const cookie = `epico_session=${match[1]}`;
  cookieCache.set(sede.branchId, { cookie, expiresAt: Date.now() + COOKIE_TTL_MS });
  return cookie;
}

/** Fuerza relogin en la próxima llamada (p. ej. si la cookie fue rechazada). */
function invalidate(sede: EpicoSede): void {
  cookieCache.delete(sede.branchId);
}

async function fetchDayPage(sede: EpicoSede, iso: string, offset: number, cookie: string): Promise<{ rows: Record<string, unknown>[]; expired: boolean }> {
  const qs = new URLSearchParams({
    search: '',
    order: 'asc',
    offset: String(offset),
    limit: String(PAGE_LIMIT),
    start_date: `${iso} 00:00:00`,
    end_date: `${iso} 23:59:59`,
    'filters[]': '',
  });
  const res = await fetch(`${sede.baseUrl}/sales/search?${qs}`, {
    headers: { 'X-Requested-With': 'XMLHttpRequest', Cookie: cookie },
  });
  const text = await res.text();
  if (!text.trimStart().startsWith('{')) {
    return { rows: [], expired: true }; // la cookie expiró o la sesión no es válida
  }
  const data = JSON.parse(text) as { rows?: Record<string, unknown>[] };
  const rows = (data.rows ?? []).filter(
    (r) => r.sale_id !== '-' && !String(r.sale_time).includes('Total'),
  );
  return { rows, expired: false };
}

/** Trae todas las ventas de un día (YYYY-MM-DD en la zona del POS), ya limpias. */
export async function ventasDelDia(sede: EpicoSede, iso: string): Promise<EpicoRow[]> {
  let cookie = await login(sede);
  const out: EpicoRow[] = [];
  let offset = 0;

  for (let page = 0; page < MAX_PAGES; page++) {
    let { rows, expired } = await fetchDayPage(sede, iso, offset, cookie);
    if (expired) {
      invalidate(sede);
      cookie = await login(sede);
      ({ rows, expired } = await fetchDayPage(sede, iso, offset, cookie));
      if (expired) {
        throw new AppError(`Sesión de Epico inválida (${sede.nombre}).`, 502, 'EPICO_SESSION_INVALID');
      }
    }
    if (rows.length === 0) break;

    for (const r of rows) {
      out.push({
        saleId: sacarSaleId(r.sale_id),
        fecha: parseFecha(r.sale_time),
        fechaTxt: limpiar(r.sale_time),
        cliente: limpiar(r.customer_name),
        totalPesos: pesosFromText(r.amount_due),
        paymentRaw: limpiar(r.payment_type),
        empleado: limpiar(r.employee_name),
        consecutivo: limpiar(r.consecutive_name),
        mesa: limpiar(r.dinner_tables_name),
        factura: limpiar(r.invoice_number),
        cufe: limpiar(r.sale_fe_cufe),
      });
    }
    if (rows.length < PAGE_LIMIT) break;
    offset += PAGE_LIMIT;
  }
  return out;
}

/** Ventas entre dos instantes (fecha + hora). Recorre los días del rango y filtra por hora. */
export async function ventasEntre(sede: EpicoSede, desde: Date, hasta: Date): Promise<EpicoRow[]> {
  const dias: string[] = [];
  const cursor = new Date(desde.getFullYear(), desde.getMonth(), desde.getDate());
  const fin = new Date(hasta.getFullYear(), hasta.getMonth(), hasta.getDate());
  while (cursor <= fin) {
    dias.push(isoDay(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  let todas: EpicoRow[] = [];
  for (const iso of dias) {
    todas = todas.concat(await ventasDelDia(sede, iso));
  }
  return todas.filter((v) => v.fecha && v.fecha >= desde && v.fecha <= hasta);
}

export const _internals = { limpiar, pesosFromText, sacarSaleId, parseFecha, isoDay };
