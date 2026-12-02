import { apiClient } from '@/services/apiClient';

export interface EpicoResumen {
  count: number;
  total_cents: number;
  efectivo_cents: number;
  datafono_cents: number;
  transferencia_cents: number;
  otros_cents: number;
}

export interface EpicoVenta {
  sale_id: string;
  fecha: string | null;
  cliente: string;
  total_cents: number;
  metodo: string;
  empleado: string;
  factura: string;
  /** Factura anulada o nota crédito: no cuenta en el total. */
  anulada: boolean;
  tipo: 'venta' | 'anulada' | 'nota_credito';
}

export interface EpicoUltimaVenta {
  total_cents: number;
  at: string;
}

export interface EpicoDashboardPunto {
  branch: string;
  sede: string;
  ok: boolean;
  resumen?: EpicoResumen;
  ultima?: EpicoUltimaVenta | null;
  error?: string;
}

export interface EpicoDia {
  fecha: string;
  total_cents: number | null;
  count: number | null;
  efectivo_cents?: number | null;
  datafono_cents?: number | null;
  transferencia_cents?: number | null;
  otros_cents?: number | null;
}

export interface EpicoRangoPunto {
  branch: string;
  sede: string;
  ok: boolean;
  error?: string;
  dias: EpicoDia[];
}

export interface EpicoRango {
  from: string;
  to: string;
  puntos: EpicoRangoPunto[];
}

export interface EpicoDashboard {
  fecha: string;
  total_cents: number;
  puntos: EpicoDashboardPunto[];
}

export interface EpicoVentasDia {
  branch: string;
  sede: string;
  fecha: string;
  resumen: EpicoResumen;
  ventas?: EpicoVenta[];
}

export interface EpicoReconcile {
  branch: string;
  sede: string;
  desde: string;
  hasta: string;
  resumen: EpicoResumen;
  ventas?: EpicoVenta[];
}

export type EpicoConnKind = 'web' | 'mysql';

export interface EpicoIntegration {
  branchId: string;
  nombre: string;
  baseUrl: string;
  username: string;
  hasPassword: boolean;
  enabled: boolean;
  openingTime: string;
  nightCloseTime: string;
  kind: EpicoConnKind;
  mysqlHost: string;
  mysqlPort: number;
  mysqlDatabase: string;
}

export interface ArqueoSalesParams {
  branch: string;
  date: string;
  allDay: boolean;
  sequence: number;
  declaredClose?: string | null;
  prevClose?: string | null;
  sendTime?: string | null;
}

export interface EpicoTestResult {
  ok: boolean;
  sede: string;
  fecha: string;
  count: number;
  total_cents: number;
}

export interface EpicoConciliationCategory {
  cash_cents: number;
  epico_cents: number;
  diff_cents: number;
}

export interface EpicoConciliationRow {
  date: string;
  branch: string;
  sede: string;
  cash_sales_cents: number;
  epico_sales_cents: number | null;
  diff_cents: number | null;
  categories: {
    efectivo: EpicoConciliationCategory;
    datafono: EpicoConciliationCategory;
    transferencia: EpicoConciliationCategory;
    otros: EpicoConciliationCategory;
  };
  categories_incomplete: boolean;
  cash_status: 'ok' | 'sin_cuadres' | 'sin_confirmados';
  pending_count: number;
  confirmed_count: number;
  epico_ok: boolean;
  epico_error?: string;
}

export interface EpicoConciliation {
  from: string;
  to: string;
  rows: EpicoConciliationRow[];
  totals: {
    cash_sales_cents: number;
    epico_sales_cents: number;
    diff_cents: number;
    days_without_confirmed: number;
    epico_errors: number;
  };
}

export interface SaveIntegrationPayload {
  baseUrl: string;
  username: string;
  password?: string;
  enabled?: boolean;
  openingTime?: string;
  nightCloseTime?: string;
  kind?: EpicoConnKind;
  mysqlHost?: string;
  mysqlPort?: number;
  mysqlDatabase?: string;
}

const enc = encodeURIComponent;

export const epicoService = {
  dashboard: (date?: string) =>
    apiClient<EpicoDashboard>(`/api/epico/dashboard${date ? `?date=${enc(date)}` : ''}`),
  range: (from: string, to: string) =>
    apiClient<EpicoRango>(`/api/epico/range?from=${enc(from)}&to=${enc(to)}`),
  conciliation: (from: string, to: string) =>
    apiClient<EpicoConciliation>(`/api/epico/conciliation?from=${enc(from)}&to=${enc(to)}`),
  sales: (branch: string, date?: string, detalle = false) =>
    apiClient<EpicoVentasDia>(`/api/epico/sales?branch=${enc(branch)}${date ? `&date=${enc(date)}` : ''}${detalle ? '&detalle=1' : ''}`),
  reconcile: (branch: string, from: string, to: string) =>
    apiClient<EpicoReconcile>(`/api/epico/reconcile?branch=${enc(branch)}&from=${enc(from)}&to=${enc(to)}`),

  // Venta real de un arqueo con la ventana calculada por el servidor (reglas + horas de la sede).
  arqueoSales: (p: ArqueoSalesParams) => {
    const q = new URLSearchParams({ branch: p.branch, date: p.date, allDay: p.allDay ? '1' : '0', sequence: String(p.sequence), detalle: '1' });
    if (p.declaredClose) q.set('declaredClose', p.declaredClose);
    if (p.prevClose) q.set('prevClose', p.prevClose);
    if (p.sendTime) q.set('sendTime', p.sendTime);
    return apiClient<EpicoReconcile>(`/api/epico/arqueo-sales?${q.toString()}`);
  },

  // Configuración (solo admin del sistema)
  integrations: () => apiClient<EpicoIntegration[]>('/api/epico/integrations'),
  saveIntegration: (branchId: string, payload: SaveIntegrationPayload) =>
    apiClient<EpicoIntegration>(`/api/epico/integrations/${enc(branchId)}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteIntegration: (branchId: string) =>
    apiClient<{ ok: true }>(`/api/epico/integrations/${enc(branchId)}`, { method: 'DELETE' }),
  testIntegration: (branchId: string) =>
    apiClient<EpicoTestResult>(`/api/epico/integrations/${enc(branchId)}/test`, { method: 'POST', body: '{}' }),
};
