import { parseCOPInput } from '@/utils/money';

export const TRANSFER_LABEL_DECORACION = 'decoracion';

export interface TransferCaptureItem {
  id: string;
  amount: string;
  label: '' | typeof TRANSFER_LABEL_DECORACION;
}

export function syncTransferItems(current: TransferCaptureItem[], ids: string[]): TransferCaptureItem[] {
  const byId = new Map(current.map((item) => [item.id, item]));
  return ids.filter((id, index) => id && ids.indexOf(id) === index).map((id) => byId.get(id) ?? { id, amount: '', label: '' });
}

export function transferItemsTotalCOP(items: TransferCaptureItem[]): number {
  return items.reduce((sum, item) => sum + (parseCOPInput(item.amount) || 0), 0);
}

export function transferItemsFromDraft(ids: string[], stored?: TransferCaptureItem[] | null): TransferCaptureItem[] {
  return syncTransferItems(stored ?? [], ids);
}
