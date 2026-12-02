import type { CashClosing, CashClosingEvidence } from '@/types';
import { EvidenceGallery } from '@/components/EvidenceGallery';
import { RemoveTransferButton } from '@/features/cuadres/evidencias/RemoveTransferButton';
import { formatCOP } from '@/utils/money';

interface CashEvidenceProps {
  cash: CashClosing;
  cashierName?: string;
  reviewerName?: string;
  scope?: 'cashier' | 'admin' | 'treasury' | 'all';
  omitTransfers?: boolean;
}

function uniqueIds(ids: Array<string | null | undefined>, seen: Set<string>): string[] {
  const out: string[] = [];
  for (const id of ids) {
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out;
}

export function buildCashEvidenceItems(
  cash: Pick<CashClosing, 'evidence' | 'card_evidence' | 'transfer_evidence' | 'pos_evidence' | 'pos_evidence_extra' | 'sales_evidence' | 'discount_evidence' | 'created_at' | 'reviewed_at' | 'confirmed_at' | 'transfer_reviews'>,
  options: { cashierName?: string; reviewerName?: string; scope?: CashEvidenceProps['scope']; omitTransfers?: boolean } = {},
): CashClosingEvidence[] {
  const scope = options.scope ?? 'all';
  const seen = new Set<string>();
  const items: CashClosingEvidence[] = [];
  if (scope === 'cashier' || scope === 'all') {
    const cardPhotos = uniqueIds([cash.evidence, ...(cash.card_evidence || [])], seen);
    cardPhotos.forEach((id, index) => {
      items.push({
        id,
        label: cardPhotos.length > 1 ? `Cierre datáfono ${index + 1}` : 'Cierre datáfono',
        at: cash.created_at,
        uploadedBy: options.cashierName,
      });
    });
    if (!options.omitTransfers) {
      uniqueIds(cash.transfer_evidence || [], seen).forEach((id, index) => {
        const review = (cash.transfer_reviews || []).find((row) => row.evidenceId === id);
        const tag = review?.label === 'decoracion' ? ' · Decoración' : '';
        const value = review?.declaredCents ? ` · ${formatCOP(review.declaredCents)}` : '';
        items.push({ id, kind: 'transfer', label: `Foto de transferencia ${index + 1}${tag}${value}`, at: cash.created_at, uploadedBy: options.cashierName });
      });
    }
    const posPhotos = uniqueIds([cash.pos_evidence, ...(cash.pos_evidence_extra || [])], seen);
    posPhotos.forEach((id, index) => {
      items.push({
        id,
        label: posPhotos.length > 1 ? `Tirilla de cierre POS ${index + 1}` : 'Tirilla de cierre POS',
        at: cash.created_at,
        uploadedBy: options.cashierName,
      });
    });
  }
  if ((scope === 'admin' || scope === 'all') && cash.sales_evidence && !seen.has(cash.sales_evidence)) {
    seen.add(cash.sales_evidence);
    items.push({ id: cash.sales_evidence, label: 'Soporte de ventas', at: cash.reviewed_at ?? undefined, uploadedBy: options.reviewerName });
  }
  if ((scope === 'treasury' || scope === 'all') && cash.discount_evidence && !seen.has(cash.discount_evidence)) {
    items.push({ id: cash.discount_evidence, label: 'Autorización de descuento', at: cash.confirmed_at ?? undefined });
  }
  return items;
}

export function CashTransferGallery({ cash, cashierName }: { cash: CashClosing; cashierName?: string }) {
  const items = buildCashEvidenceItems(cash, { cashierName, scope: 'cashier' }).filter((item) => item.kind === 'transfer');
  if (!items.length) return <p className="help">No hay transferencias en este cuadre.</p>;
  return (
    <EvidenceGallery
      items={items}
      cashId={cash.id}
      itemFooter={({ item }) => <RemoveTransferButton cashId={cash.id} evidenceId={item.id} />}
    />
  );
}

export function CashEvidence({ cash, cashierName, reviewerName, scope = 'all', omitTransfers = false }: CashEvidenceProps) {
  const items = buildCashEvidenceItems(cash, { cashierName, reviewerName, scope, omitTransfers });
  return (
    <div id={scope === 'cashier' ? 'cuadre-evidencias' : undefined}>
      <EvidenceGallery
        items={items}
        cashId={cash.id}
        itemFooter={({ item }) => (item.kind === 'transfer' ? <RemoveTransferButton cashId={cash.id} evidenceId={item.id} /> : null)}
      />
    </div>
  );
}
