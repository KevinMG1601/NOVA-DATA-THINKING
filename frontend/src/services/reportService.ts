import { apiBlob, apiClient } from '@/services/apiClient';

export interface SalesReport {
  date: string;
  shift: string;
  branch: string;
  columns: Array<{
    branch: string;
    name: string;
    sales: number;
    cash: number;
    card: number;
    transfer: number;
    expenses: number;
    cashierTotal: number;
    difference: number;
    closings: number;
  }>;
  totals: {
    sales: number;
    cash: number;
    card: number;
    transfer: number;
    expenses: number;
    cashierTotal: number;
    difference: number;
    closings: number;
  };
  closings: Array<{
    id: string;
    branch: string;
    branch_name: string;
    shift: string;
    cashier: string;
    cashier_name: string;
    sales: number;
    cash: number;
    card: number;
    transfer: number;
    expenses: number;
  }>;
}

export interface ExpenseReport {
  date: string;
  count: number;
  total_cents: number;
  branches: Array<{ id: string; name: string; count: number; total_cents: number }>;
  expenses: Array<{
    id: string;
    branch: string;
    branch_name: string;
    amount_cents: number;
    reason: string;
    merchant: string;
    shift: string;
    cashier: string;
    cashier_name: string;
    cash_id: string | null;
    cash_shift: string;
    evidence: string | null;
  }>;
}

export interface CashierReport {
  from: string;
  to: string;
  closings: number;
  discount_cents: number;
  company_cents: number;
  corrections: number;
  requests: number;
  cashiers: Array<{
    cashier: string;
    name: string;
    closings: number;
    discount_cents: number;
    company_cents: number;
    requests: number;
    corrections: number;
    rows: Array<{
      id: string;
      date: string;
      branch: string;
      branch_name: string;
      shift: string;
      sales: number;
      discount_cents: number;
      company_cents: number;
      corrections: number;
      requests: string[];
    }>;
  }>;
}

function query(params: Record<string, string>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value) search.set(key, value);
  }
  const text = search.toString();
  return text ? `?${text}` : '';
}

export interface SavedReportFile {
  id: string;
  kind: string;
  title: string;
  from_date: string;
  to_date: string;
  branch?: string;
  shift?: string;
  created_at: string;
  byte_size: number;
}

export const reportService = {
  sales: (params: { date: string; branch?: string; shift?: string }) =>
    apiClient<SalesReport>(`/api/reports/sales${query(params)}`),
  expenses: (date: string) => apiClient<ExpenseReport>(`/api/reports/expenses${query({ date })}`),
  cashiers: (from: string, to: string) => apiClient<CashierReport>(`/api/reports/cashiers${query({ from, to })}`),
  files: (kind: string) => apiClient<SavedReportFile[]>(`/api/reports/files${query({ kind })}`),
  saveSales: (params: { date: string; branch?: string; shift?: string }) =>
    apiClient<SavedReportFile>('/api/reports/sales/pdf', { method: 'POST', body: JSON.stringify(params) }),
  saveExpenses: (date: string) =>
    apiClient<SavedReportFile>('/api/reports/expenses/pdf', { method: 'POST', body: JSON.stringify({ date }) }),
  saveCashiers: (from: string, to: string) =>
    apiClient<SavedReportFile>('/api/reports/cashiers/pdf', { method: 'POST', body: JSON.stringify({ from, to }) }),
  saveEpicoConciliation: (from: string, to: string) =>
    apiClient<SavedReportFile>('/api/reports/epico-conciliation/pdf', { method: 'POST', body: JSON.stringify({ from, to }) }),
  download: (id: string) => apiBlob(`/api/reports/files/${id}`),
  remove: (id: string) => apiClient<{ ok: true }>(`/api/reports/files/${id}`, { method: 'DELETE' }),
};
