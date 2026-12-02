import { apiClient } from '@/services/apiClient';
import type { PendingCorrectionItem } from '@/features/cuadres/corrections/pendingCorrections';
import type { CashClosing, CorrectionRequest, FieldCorrection, TransferReview } from '@/types';

export interface CreateCashPayload {
  branch: string;
  date: string;
  shift: string;
  cash: number | string;
  card: number | string;
  transfer: number | string;
  notes?: string;
  notes_evidence?: string[];
  evidence: string;
  card_evidence?: string[];
  pos_evidence: string;
  transfer_evidence?: string[];
  transfer_items?: Array<{ id: string; amount: string; label: string | null }>;
  denominations?: Record<string, number>;
  cashier?: string;
  creation_reason?: string;
  draft_id?: string;
  id?: string;
  devoluciones?: Array<{ id?: string; amount: string; reason: string }>;
  expense_ids?: string[];
}

export interface ReviewCashPayload {
  sales_mode: 'total' | 'categories';
  sales?: number | string;
  categories?: Array<{ name: string; amount: number | string }>;
  notes: string;
  evidence?: string;
  version: number;
  segment_id?: string;
}

export interface ConfirmCashPayload {
  difference_action: 'confirm' | 'correct';
  real_difference?: number | string;
  correction_reason?: string;
  notes: string;
  evidence?: string;
  version: number;
  treasury_sales?: Array<{ name: string; cents: number }>;
  transfer_exception_reason?: string;
}

export function cashListPath(range?: { from?: string; to?: string }): string {
  const params = new URLSearchParams();
  if (range?.from) params.set('from', range.from);
  if (range?.to) params.set('to', range.to);
  const query = params.toString();
  return query ? `/api/cash?${query}` : '/api/cash';
}

export const cashClosingService = {
  list: (range?: { from?: string; to?: string }) => apiClient<CashClosing[]>(cashListPath(range)),
  listOwnDrafts: () => apiClient<CashClosing[]>('/api/cash/drafts'),
  listPendingCorrections: () => apiClient<PendingCorrectionItem[]>('/api/cash/pending-corrections'),
  get: (id: string) => apiClient<CashClosing>(`/api/cash/${id}`),
  create: (payload: CreateCashPayload) =>
    apiClient<CashClosing>('/api/cash', { method: 'POST', body: JSON.stringify(payload) }),
  saveDraft: (payload: Record<string, unknown>) =>
    apiClient<CashClosing>('/api/cash/drafts', { method: 'POST', body: JSON.stringify(payload) }),
  deleteDraft: (id: string) =>
    apiClient<{ ok: boolean }>(`/api/cash/${id}`, { method: 'DELETE' }),
  deleteSegmentDraft: (dayId: string) =>
    apiClient<{ ok: boolean }>(`/api/cash/${dayId}/segment-draft`, { method: 'DELETE' }),
  review: (id: string, payload: ReviewCashPayload) =>
    apiClient<CashClosing>(`/api/cash/${id}/review`, { method: 'POST', body: JSON.stringify(payload) }),
  confirm: (id: string, payload: ConfirmCashPayload) =>
    apiClient<CashClosing>(`/api/cash/${id}/confirm`, { method: 'POST', body: JSON.stringify(payload) }),
  saveTreasurySales: (id: string, payload: { treasury_sales: Array<{ name: string; cents: number }>; version: number }) =>
    apiClient<CashClosing>(`/api/cash/${id}/treasury-sales`, { method: 'POST', body: JSON.stringify(payload) }),

  setDevoluciones: (id: string, payload: { decisions: Array<{ id: string; affects: boolean | null }>; version: number }) =>
    apiClient<CashClosing>(`/api/cash/${id}/devoluciones`, { method: 'POST', body: JSON.stringify(payload) }),
  requestCorrection: (id: string, payload: Record<string, unknown>) =>
    apiClient<{ cash: CashClosing; requests: CorrectionRequest[] }>(`/api/cash/${id}/corrections`, { method: 'POST', body: JSON.stringify(payload) }),
  markCorrectionRead: (id: string, requestId: string) =>
    apiClient<CorrectionRequest>(`/api/cash/${id}/corrections/${requestId}/read`, { method: 'POST', body: JSON.stringify({}) }),
  remindCorrection: (id: string, requestId: string) =>
    apiClient<CorrectionRequest>(`/api/cash/${id}/corrections/${requestId}/remind`, { method: 'POST', body: JSON.stringify({}) }),
  resolveCorrection: (id: string, requestId: string) =>
    apiClient<CorrectionRequest>(`/api/cash/${id}/corrections/${requestId}/resolve`, { method: 'POST', body: JSON.stringify({}) }),
  respondCorrection: (id: string, payload: Record<string, unknown>) =>
    apiClient<CashClosing>(`/api/cash/${id}/corrections/respond`, { method: 'POST', body: JSON.stringify(payload) }),
  adminCorrect: (id: string, payload: Record<string, unknown>) =>
    apiClient<CashClosing>(`/api/cash/${id}/admin-correct`, { method: 'POST', body: JSON.stringify(payload) }),
  cancel: (id: string, payload: { reason: string; version?: number }) =>
    apiClient<CashClosing>(`/api/cash/${id}/cancel`, { method: 'POST', body: JSON.stringify(payload) }),
  revertConfirmation: (id: string, payload: { reason: string; confirm: true; version?: number }) =>
    apiClient<CashClosing>(`/api/cash/${id}/revert-confirmation`, { method: 'POST', body: JSON.stringify(payload) }),
  reviewTransfer: (id: string, evidenceId: string, payload: Record<string, unknown>) =>
    apiClient<CashClosing & { transfer_reviews?: TransferReview[] }>(`/api/cash/${id}/transfers/${evidenceId}/review`, { method: 'POST', body: JSON.stringify(payload) }),
  confirmPendingTransfers: (id: string, payload: { version: number; expected: number }) =>
    apiClient<CashClosing & { confirmed?: number }>(`/api/cash/${id}/transfers/confirm-pending`, { method: 'POST', body: JSON.stringify(payload) }),
  importSales: (csv: string) =>
    apiClient<{ reviewed: number }>('/api/cash/import-sales', { method: 'POST', body: JSON.stringify({ csv }) }),
  audit: (id: string) => apiClient<unknown[]>(`/api/cash/${id}/audit`),
  removeTransferPhoto: (cashId: string, evidenceId: string) =>
    apiClient<CashClosing>(`/api/cash/${cashId}/transfers/${evidenceId}`, { method: 'DELETE' }),
  fieldCorrections: (item: CashClosing): FieldCorrection[] => item.field_corrections || [],
};
