import { apiClient } from '@/services/apiClient';
import type { LowReport } from '@/types';

export interface CreateLowPayload {
  branch: string;
  date: string;
  product?: string;
  product_name?: string;
  unit: 'kg' | 'unidad';
  quantity: number | string;
  reason: string;
  responsibles: string[];
  new_responsibles?: string[];
  evidence: string;
}

export interface ReviewLowPayload {
  status: 'Aprobada' | 'Rechazada';
  notes: string;
  responsibles: string[];
  new_responsibles?: string[];
}

export interface AuthorizeLowPayload {
  reference: string;
  evidence: string;
}

export const lowReportService = {
  list: () => apiClient<LowReport[]>('/api/losses'),
  get: (id: string) => apiClient<LowReport>(`/api/losses/${id}`),
  create: (payload: CreateLowPayload) =>
    apiClient<LowReport>('/api/losses', { method: 'POST', body: JSON.stringify(payload) }),
  review: (id: string, payload: ReviewLowPayload) =>
    apiClient<LowReport>(`/api/losses/${id}/review`, { method: 'POST', body: JSON.stringify(payload) }),
  authorize: (id: string, payload: AuthorizeLowPayload) =>
    apiClient<LowReport>(`/api/losses/${id}/authorize`, { method: 'POST', body: JSON.stringify(payload) }),
};
