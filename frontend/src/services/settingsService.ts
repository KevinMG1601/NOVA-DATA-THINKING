import type { CashPhotoLimits } from '@/types';
import { apiClient } from '@/services/apiClient';

export const settingsService = {
  cashPhotoLimits: () => apiClient<CashPhotoLimits>('/api/settings/cash-photo-limits'),
  saveCashPhotoLimits: (payload: CashPhotoLimits) => apiClient<CashPhotoLimits>('/api/settings/cash-photo-limits', {
    method: 'PATCH',
    body: JSON.stringify(payload),
  }),
};
