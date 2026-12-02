import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { cashMutationKeys, invalidateKeys } from '@/app/queryInvalidation';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { cashClosingService } from '@/services/cashClosingService';
import { hasPermission } from '@/utils/permissions';

export function RemoveTransferButton({ cashId, evidenceId }: { cashId: string; evidenceId: string }) {
  const { role } = useAuth();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const mutation = useMutation({
    mutationFn: () => cashClosingService.removeTransferPhoto(cashId, evidenceId),
    onSuccess: async () => {
      await invalidateKeys(queryClient, cashMutationKeys(cashId));
      push('Foto de transferencia eliminada.');
      setOpen(false);
    },
  });
  if (!hasPermission(role ?? undefined, 'delete_transfer_evidence')) return null;
  return (
    <>
      <button type="button" className="transfer-remove" aria-label="Eliminar imagen" onClick={() => setOpen(true)}>
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
          <path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13M10 11v6M14 11v6" />
        </svg>
      </button>
      <ConfirmDialog
        open={open}
        title="Eliminar foto de transferencia"
        message="Se quita esta foto del cuadre. Si tenía un valor, ese valor sale del total de transferencias."
        confirmLabel="Eliminar"
        danger
        busy={mutation.isPending}
        onClose={() => setOpen(false)}
        onConfirm={() => mutation.mutate()}
      />
    </>
  );
}
