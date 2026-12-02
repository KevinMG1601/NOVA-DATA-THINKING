import { useCallback } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/app/queryClient';
import { cashClosingService, type CreateCashPayload } from '@/services/cashClosingService';
import { clearLocalDraft } from '@/utils/cashDraftStorage';
import { buildSubmitPayload, type SubmitBuildContext } from './cashCreateHelpers';

export interface UseCashSubmissionOptions {
  userId: string | undefined;
  onSubmitStart: () => void;
  onSent: (cashId: string) => void;
  onError: (message: string) => void;
}

export interface UseCashSubmissionReturn {
  submit: (context: SubmitBuildContext) => void;
  isPending: boolean;
}

export function useCashSubmission(options: UseCashSubmissionOptions): UseCashSubmissionReturn {
  const { userId, onSubmitStart, onSent, onError } = options;
  const queryClient = useQueryClient();

  const mutation = useMutation({
    mutationFn: (payload: CreateCashPayload) => cashClosingService.create(payload),
    onSuccess: async (saved) => {
      onSubmitStart();
      await queryClient.invalidateQueries({ queryKey: queryKeys.cash });
      await queryClient.invalidateQueries({ queryKey: queryKeys.expenses });
      if (userId) clearLocalDraft(userId);
      onSent(saved.id);
    },
    onError: (err: Error) => {
      onError(err.message);
    },
  });

  const submit = useCallback((context: SubmitBuildContext) => {
    const payload = buildSubmitPayload(context);
    mutation.mutate(payload);
  }, [mutation]);

  return {
    submit,
    isPending: mutation.isPending,
  };
}
