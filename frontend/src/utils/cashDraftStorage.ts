const PREFIX = 'carbones-cash-draft:';

export interface CashDraftPayload {
  id?: string;
  branch: string;
  date: string;
  shift: string;
  cashier?: string;
  creation_reason?: string;
  card: string;
  transfer: string;
  notes: string;
  denoms: Record<string, number>;
  evidence: string[];
  transfers: string[];
  transferItems?: Array<{ id: string; amount: string; label: '' | 'decoracion' }>;
  posEvidence: string[];
  notesEvidence?: string[];
  step: number;
}

export function draftKey(userId: string): string {
  return `${PREFIX}${userId}`;
}

export function readLocalDraft(userId: string): CashDraftPayload | null {
  try {
    const raw = localStorage.getItem(draftKey(userId));
    return raw ? JSON.parse(raw) as CashDraftPayload : null;
  } catch {
    return null;
  }
}

export function writeLocalDraft(userId: string, payload: CashDraftPayload): void {
  try {
    localStorage.setItem(draftKey(userId), JSON.stringify(payload));
  } catch {
    /* ignore quota */
  }
}

export function clearLocalDraft(userId: string): void {
  try {
    localStorage.removeItem(draftKey(userId));
  } catch {
    /* ignore */
  }
}
