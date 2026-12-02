import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CashClosing, TransferReview } from '@/types';
import { cashClosingService } from '@/services/cashClosingService';
import { queryKeys } from '@/app/queryClient';
import { EvidenceGallery } from '@/components/EvidenceGallery';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { RemoveTransferButton } from '@/features/cuadres/evidencias/RemoveTransferButton';
import { StatusBadge } from '@/components/StatusBadge';
import { CurrencyInput } from '@/components/CurrencyInput';
import { useToast } from '@/context/ToastContext';
import { centsFromCOP, formatCOP, parseCOPInput } from '@/utils/money';
import {
  TRANSFER_CHARGE_CASHIER,
  TRANSFER_CHARGE_COMPANY,
  TRANSFER_CHARGE_DUPLICATE,
  TRANSFER_CONFIRMED,
  TRANSFER_PENDING,
  TRANSFER_REJECTED,
  transferChargeLabel,
  transferCommentRequired,
  transferGalleryTone,
  transferPhotoLabel,
  transferStatusBadge,
  type TransferChargeTo,
} from '@/utils/transferReview';

function copFromCents(cents: number): string {
  return String(Math.round(cents / 100));
}

export function TransferReviewList({ cash }: { cash: CashClosing }) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const reviews = cash.transfer_reviews || [];
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [reason, setReason] = useState('');
  const [amount, setAmount] = useState('');
  const [chargeTo, setChargeTo] = useState<TransferChargeTo | 'correct' | ''>('');
  const [error, setError] = useState('');
  const [confirmAllOpen, setConfirmAllOpen] = useState(false);
  const pending = reviews.filter((row) => row.status === TRANSFER_PENDING).length;
  const rejected = reviews.filter((row) => row.status === TRANSFER_REJECTED);
  const rejecting = reviews.find((row) => row.evidenceId === rejectingId) ?? null;

  useEffect(() => {
    if (!rejecting) {
      setReason('');
      setAmount('');
      setChargeTo('');
      setError('');
      return;
    }
    setReason(rejecting.comment || '');
    setAmount(rejecting.amountCents ? copFromCents(rejecting.amountCents) : rejecting.declaredCents ? copFromCents(rejecting.declaredCents) : '');
    setChargeTo(rejecting.chargeTo === TRANSFER_CHARGE_CASHIER || rejecting.chargeTo === TRANSFER_CHARGE_COMPANY || rejecting.chargeTo === TRANSFER_CHARGE_DUPLICATE ? rejecting.chargeTo : '');
    setError('');
  }, [rejecting?.evidenceId]);

  const confirmAll = useMutation({
    mutationFn: () => cashClosingService.confirmPendingTransfers(cash.id, {
      version: cash.version,
      expected: pending,
    }),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.cashDetail(cash.id) });
      push(saved.confirmed === 1 ? '1 transferencia confirmada.' : `${saved.confirmed ?? pending} transferencias confirmadas.`);
      setConfirmAllOpen(false);
    },
    onError: (err: Error) => {
      setError(err.message);
      setConfirmAllOpen(false);
    },
  });

  const mutation = useMutation({
    mutationFn: ({ evidenceId, status, note, amountValue, charge }: { evidenceId: string; status: string; note: string; amountValue?: string; charge?: string }) =>
      cashClosingService.reviewTransfer(cash.id, evidenceId, {
        status,
        comment: note,
        amount: amountValue,
        charge_to: charge,
        version: cash.version,
      }),
    onSuccess: async (_saved, variables) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.cashDetail(cash.id) });
      push(variables.status === TRANSFER_PENDING ? 'Confirmación revertida; queda pendiente.' : variables.status === TRANSFER_REJECTED ? 'Transferencia rechazada.' : variables.amountValue ? 'Transferencia confirmada con el valor corregido.' : 'Transferencia confirmada.');
      if (variables.evidenceId === rejectingId) setRejectingId(null);
    },
    onError: (err: Error) => setError(err.message),
  });

  function confirmRow(row: TransferReview) {
    setError('');
    mutation.mutate({
      evidenceId: row.evidenceId,
      status: TRANSFER_CONFIRMED,
      note: '',
    });
  }

  function revertRow(row: TransferReview) {
    setError('');
    mutation.mutate({
      evidenceId: row.evidenceId,
      status: TRANSFER_PENDING,
      note: '',
    });
  }

  function startReject(row: TransferReview) {
    setRejectingId(row.evidenceId);
    setReason(row.comment || '');
    setAmount(row.amountCents ? copFromCents(row.amountCents) : row.declaredCents ? copFromCents(row.declaredCents) : '');
    setChargeTo(row.chargeTo === TRANSFER_CHARGE_CASHIER || row.chargeTo === TRANSFER_CHARGE_COMPANY || row.chargeTo === TRANSFER_CHARGE_DUPLICATE ? row.chargeTo : '');
    setError('');
  }

  function submitReject() {
    if (!rejecting) return;
    const note = reason.trim();
    const amountCents = centsFromCOP(parseCOPInput(amount) || 0);
    if (amountCents <= 0) {
      setError('Indica el valor de esa transferencia.');
      return;
    }
    if (chargeTo === 'correct') {
      setError('');
      mutation.mutate({
        evidenceId: rejecting.evidenceId,
        status: TRANSFER_CONFIRMED,
        note,
        amountValue: amount,
      });
      return;
    }
    if (transferCommentRequired(TRANSFER_REJECTED) && !note) {
      setError('El comentario es obligatorio para rechazar el comprobante.');
      return;
    }
    if (chargeTo !== TRANSFER_CHARGE_CASHIER && chargeTo !== TRANSFER_CHARGE_COMPANY && chargeTo !== TRANSFER_CHARGE_DUPLICATE) {
      setError('Indica qué pasó con esta transferencia.');
      return;
    }
    setError('');
    mutation.mutate({
      evidenceId: rejecting.evidenceId,
      status: TRANSFER_REJECTED,
      note,
      amountValue: amount,
      charge: chargeTo,
    });
  }

  if (!reviews.length) return <p className="help">No hay comprobantes de transferencia.</p>;

  return (
    <article className="transfer-review">
      <header className="transfer-review-head">
        <div>
          <h3>Transferencias</h3>
          <p className="help">
            Confirma si cada comprobante sí entró al banco. Si no entró, indica si se descuenta al cajero, lo asume la empresa o es una duplicada. Si el valor está mal, corrígelo y confírmala.
            {' · '}
            {pending ? `${pending} pendiente${pending === 1 ? '' : 's'}` : 'Todas revisadas'}
            {rejected.length ? ` · ${rejected.length} rechazada${rejected.length === 1 ? '' : 's'}` : ''}
          </p>
        </div>
        <StatusBadge status={pending ? TRANSFER_PENDING : rejected.length ? TRANSFER_REJECTED : TRANSFER_CONFIRMED} />
      </header>
      {pending > 0 ? (
        <div className="actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={confirmAll.isPending || mutation.isPending}
            onClick={() => { setError(''); setConfirmAllOpen(true); }}
          >
            Confirmar todas ({pending})
          </button>
        </div>
      ) : null}
      {error && !rejectingId ? <div className="error">{error}</div> : null}
      <ConfirmDialog
        open={confirmAllOpen}
        title="Confirmar transferencias"
        message={`Se confirman ${pending} transferencia${pending === 1 ? '' : 's'} pendiente${pending === 1 ? '' : 's'} de este cuadre. Quedan como confirmadas en banco.`}
        confirmLabel="Confirmar todas"
        busy={confirmAll.isPending}
        onClose={() => setConfirmAllOpen(false)}
        onConfirm={() => confirmAll.mutate()}
      />
      <EvidenceGallery
        cashId={cash.id}
        items={reviews.map((row, index) => ({
          id: row.evidenceId,
          label: transferPhotoLabel(index, row, formatCOP),
          at: cash.created_at,
          tone: transferGalleryTone(row.status),
          badge: transferStatusBadge(row.status),
        }))}
        itemClassName={({ item }) => (item.id === rejectingId ? 'gallery-card--editing' : undefined)}
        itemFooter={({ item }) => {
          const row = reviews.find((entry) => entry.evidenceId === item.id);
          if (!row || row.status === TRANSFER_CONFIRMED) {
            return (
              <div className="gallery-item-actions">
                {row && row.status === TRANSFER_CONFIRMED ? (
                  <button type="button" className="btn btn-secondary" disabled={mutation.isPending} onClick={() => revertRow(row)}>
                    Revertir
                  </button>
                ) : null}
                <RemoveTransferButton cashId={cash.id} evidenceId={item.id} />
              </div>
            );
          }
          const busy = mutation.isPending;
          if (row.evidenceId === rejectingId) {
            return (
              <div className="transfer-reject-form">
                <CurrencyInput
                  label="Valor de esta transferencia (COP)"
                  value={amount}
                  onChange={(event) => setAmount(event.target.value)}
                />
                <div className="choice-grid">
                  <button
                    type="button"
                    className={`choice-card ${chargeTo === TRANSFER_CHARGE_CASHIER ? 'selected' : ''}`}
                    onClick={() => setChargeTo(TRANSFER_CHARGE_CASHIER)}
                  >
                    <strong>Culpa del cajero</strong>
                    <small>Se le descuenta este valor.</small>
                  </button>
                  <button
                    type="button"
                    className={`choice-card ${chargeTo === TRANSFER_CHARGE_COMPANY ? 'selected' : ''}`}
                    onClick={() => setChargeTo(TRANSFER_CHARGE_COMPANY)}
                  >
                    <strong>Asume la empresa</strong>
                    <small>Se resta del reporte; no se le cobra al cajero.</small>
                  </button>
                  <button
                    type="button"
                    className={`choice-card ${chargeTo === TRANSFER_CHARGE_DUPLICATE ? 'selected' : ''}`}
                    onClick={() => setChargeTo(TRANSFER_CHARGE_DUPLICATE)}
                  >
                    <strong>Duplicada</strong>
                    <small>La misma transferencia se envió dos veces. Queda rechazada y no se descuenta.</small>
                  </button>
                  <button
                    type="button"
                    className={`choice-card ${chargeTo === 'correct' ? 'selected' : ''}`}
                    onClick={() => setChargeTo('correct')}
                  >
                    <strong>Corrección del valor</strong>
                    <small>Cambia el valor y se confirma con ese monto.</small>
                  </button>
                </div>
                <label className="field">
                  {chargeTo === 'correct' ? 'Nota (opcional)' : 'Motivo del rechazo'}
                  <textarea
                    value={reason}
                    placeholder={chargeTo === 'correct' ? 'Por qué cambió el valor.' : 'Explica qué pasó.'}
                    maxLength={1000}
                    onChange={(event) => setReason(event.target.value)}
                  />
                </label>
                {error ? <div className="error">{error}</div> : null}
                <div className="gallery-item-actions">
                  <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setRejectingId(null)}>
                    Cancelar
                  </button>
                  <button type="button" className={chargeTo === 'correct' ? 'btn btn-ok' : 'btn btn-danger'} disabled={busy} onClick={submitReject}>
                    {chargeTo === 'correct' ? 'Confirmar corrección' : 'Rechazar'}
                  </button>
                  <RemoveTransferButton cashId={cash.id} evidenceId={item.id} />
                </div>
              </div>
            );
          }
          if (row.status === TRANSFER_REJECTED) {
            return (
              <div className="stack">
                <p className="help">
                  {transferChargeLabel(row.chargeTo)}
                  {row.comment ? ` · ${row.comment}` : ''}
                </p>
                <div className="gallery-item-actions">
                  {row.chargeTo !== TRANSFER_CHARGE_CASHIER && row.chargeTo !== TRANSFER_CHARGE_COMPANY && row.chargeTo !== TRANSFER_CHARGE_DUPLICATE ? (
                    <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => startReject(row)}>
                      Definir cargo
                    </button>
                  ) : null}
                  <RemoveTransferButton cashId={cash.id} evidenceId={item.id} />
                </div>
              </div>
            );
          }
          return (
            <div className="stack">
              <div className="gallery-item-actions">
                <button type="button" className="transfer-action transfer-action--ok" aria-label="Confirmar" disabled={busy} onClick={() => confirmRow(row)}>
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M5 12l5 5L20 7" />
                  </svg>
                </button>
                <button type="button" className="transfer-action transfer-action--no" aria-label="Rechazar" disabled={busy} onClick={() => startReject(row)}>
                  <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                    <path d="M6 6l12 12M18 6L6 18" />
                  </svg>
                </button>
                <RemoveTransferButton cashId={cash.id} evidenceId={item.id} />
              </div>
            </div>
          );
        }}
      />
    </article>
  );
}
