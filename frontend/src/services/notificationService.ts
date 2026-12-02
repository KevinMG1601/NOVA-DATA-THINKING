import { apiBlob, apiClient } from '@/services/apiClient';
import type { NotificationItem, PushPreferences } from '@/types';

export const notificationService = {
  list: () => apiClient<NotificationItem[]>('/api/notifications'),
  markRead: (id: number) =>
    apiClient<{ ok: boolean }>(`/api/notifications/${id}/read`, { method: 'POST', body: JSON.stringify({}) }),
  markAllRead: () =>
    apiClient<{ ok: boolean; marked: number }>('/api/notifications/read-all', { method: 'POST', body: JSON.stringify({}) }),
  savePushToken: (token: string) =>
    apiClient<{ ok: boolean }>('/api/notifications/push-token', { method: 'POST', body: JSON.stringify({ token }) }),
  removePushToken: (token: string) =>
    apiClient<{ ok: boolean }>('/api/notifications/push-token/remove', { method: 'POST', body: JSON.stringify({ token }) }),
  getPreferences: () => apiClient<PushPreferences>('/api/notifications/preferences'),
  savePreferences: (prefs: Pick<PushPreferences, 'cash' | 'losses' | 'expenses'>) =>
    apiClient<PushPreferences>('/api/notifications/preferences', { method: 'POST', body: JSON.stringify(prefs) }),
  downloadPayroll: async (query: string) => {
    const { blob } = await apiBlob(`/api/payroll.csv?${query}`);
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'novedades-nomina.csv';
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  },
};
