import type { CashClosing, TransferReview } from '@/types';
import { EvidenceGallery } from '@/components/EvidenceGallery';
import { RemoveTransferButton } from '@/features/cuadres/evidencias/RemoveTransferButton';
import { formatCOP } from '@/utils/money';
import { TRANSFER_REJECTED, transferChargeLabel, transferGalleryTone, transferPhotoLabel, transferStatusBadge } from '@/utils/transferReview';

export function rejectedTransfersOf(cash: CashClosing): TransferReview[] {
  return (cash.transfer_reviews || []).filter((row) => row.status === TRANSFER_REJECTED);
}

export function RejectedTransfersList({ cash }: { cash: CashClosing }) {
  const reviews = cash.transfer_reviews || [];
  const rejected = rejectedTransfersOf(cash);
  if (!rejected.length) return <p className="help">No hay transferencias rechazadas.</p>;

  return (
    <div className="stack">
      <p className="block-title">Transferencias rechazadas</p>
      <EvidenceGallery
        cashId={cash.id}
        items={rejected.map((row) => {
          const index = reviews.findIndex((entry) => entry.evidenceId === row.evidenceId);
          return {
            id: row.evidenceId,
            label: transferPhotoLabel(index < 0 ? 0 : index, row, formatCOP),
            at: cash.created_at,
            tone: transferGalleryTone(row.status),
            badge: transferStatusBadge(row.status),
          };
        })}
        itemClassName={() => 'gallery-card--horizontal'}
        itemFooter={({ item }) => {
          const row = rejected.find((entry) => entry.evidenceId === item.id);
          if (!row) return null;
          return (
            <div className="stack">
              <div className="rejected-transfer-meta">
                <div>
                  <small>Valor</small>
                  <b>{formatCOP(row.amountCents)}</b>
                </div>
                <div>
                  <small>Decisión</small>
                  <b>{transferChargeLabel(row.chargeTo)}</b>
                </div>
                <div className="rejected-transfer-note">
                  <small>Nota</small>
                  <p>{row.comment || 'Sin nota.'}</p>
                </div>
              </div>
              <RemoveTransferButton cashId={cash.id} evidenceId={item.id} />
            </div>
          );
        }}
      />
    </div>
  );
}
