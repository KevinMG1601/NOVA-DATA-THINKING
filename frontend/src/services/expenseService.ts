import { apiClient } from '@/services/apiClient';
import type { Expense } from '@/types';

export interface CreateExpensePayload {
  branch: string;
  date: string;
  shift: string;
  amount: number | string;
  reason: string;
  merchant: string;
  evidence: string;
  cash_id?: string;
}

export const expenseService = {
  list: () => apiClient<Expense[]>('/api/expenses'),
  get: (id: string) => apiClient<Expense>(`/api/expenses/${id}`),
  create: (payload: CreateExpensePayload) =>
    apiClient<Expense>('/api/expenses', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id: string, payload: { amount: number | string; reason: string; merchant: string }) =>
    apiClient<Expense>(`/api/expenses/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),
  remove: (id: string) => apiClient<{ ok: boolean }>(`/api/expenses/${id}`, { method: 'DELETE' }),
  replaceEvidence: (id: string, evidence: string) =>
    apiClient<Expense>(`/api/expenses/${id}/evidence`, { method: 'POST', body: JSON.stringify({ evidence }) }),
};
