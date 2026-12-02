import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/app/queryClient';
import { settingsService } from '@/services/settingsService';
import { DEFAULT_CASH_PHOTO_LIMITS, type CashPhotoLimits } from '@/types';

export function useCashPhotoLimits(): CashPhotoLimits {
  const query = useQuery({
    queryKey: queryKeys.cashPhotoLimits,
    queryFn: settingsService.cashPhotoLimits,
  });
  return query.data ?? DEFAULT_CASH_PHOTO_LIMITS;
}
