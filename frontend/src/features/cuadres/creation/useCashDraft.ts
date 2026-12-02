import { useCallback, useEffect, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/app/queryClient';
import { cashClosingService } from '@/services/cashClosingService';
import { clearLocalDraft, writeLocalDraft, type CashDraftPayload } from '@/utils/cashDraftStorage';
import {
  buildDraftPayload,
  createDraftSaveManager,
  type DraftBuildContext,
  type DraftState,
} from './cashCreateHelpers';

const DEBOUNCE_MS = 800;

export interface UseCashDraftOptions {
  userId: string | undefined;
  asAdmin: boolean;
  role?: string;
  focusDraftId?: string;
  /** Cierre por día ya enviado: el borrador del cierre vive dentro de él. */
  dayId?: string | undefined;
  onRestoreDraft?: (draft: {
    id: string;
    branch: string;
    date: string;
    shift: string;
    card: string;
    notes: string;
    cashier: string;
    creationReason: string;
    evidence: string[];
    transfers: string[];
    transferItems?: Array<{ id: string; amount: string; label: '' | 'decoracion' }>;
    posEvidence: string[];
    notesEvidence?: string[];
    denoms: Record<string, number>;
  }) => void;
}

export interface UseCashDraftReturn {
  draftId: string;
  draftState: DraftState;
  saveLocalDraft: (payload: Omit<CashDraftPayload, 'id'> & { id?: string }) => void;
  markSubmitted: () => void;
  discardDraft: () => Promise<void>;
}

export function useCashDraft(
  context: DraftBuildContext,
  existingCashRows: Array<{ id: string; status: string; created_by?: string | null; cashier: string }>,
  options: UseCashDraftOptions,
): UseCashDraftReturn {
  const { userId, asAdmin, role, focusDraftId, onRestoreDraft, dayId } = options;
  const queryClient = useQueryClient();

  const [draftId, setDraftId] = useState(context.draftId);
  const [draftState, setDraftState] = useState<DraftState>('idle');

  const discardedRef = useRef(false);
  const submittedRef = useRef(false);
  const restoredIdRef = useRef<string | null>(focusDraftId ? null : (draftId || null));
  const draftIdRef = useRef(focusDraftId || draftId);
  const pageAlive = useRef(false);

  const managerRef = useRef<ReturnType<typeof createDraftSaveManager> | null>(null);
  if (!managerRef.current) {
    managerRef.current = createDraftSaveManager(DEBOUNCE_MS, setDraftState);
  }
  const manager = managerRef.current;

  useEffect(() => {
    if (!userId || discardedRef.current || submittedRef.current) return undefined;
    if (focusDraftId && restoredIdRef.current !== focusDraftId) return undefined;
    if (!context.branch || (asAdmin && !context.cashier)) return undefined;

    const payload = buildDraftPayload(context);

    manager.schedule(
      () => {
        if (discardedRef.current || submittedRef.current) return Promise.resolve({ id: draftIdRef.current });
        return cashClosingService.saveDraft({
          ...payload,
          id: draftIdRef.current || undefined,
        });
      },
      (newId) => {
        if (newId) draftIdRef.current = newId;
        if (submittedRef.current || discardedRef.current || !pageAlive.current) return;
        setDraftId(newId);
      },
      () => {},
    );

    return () => {};
  }, [
    userId, context.branch, context.date, context.shift, context.card,
    context.transfer, context.notes, context.notesEvidence, context.denoms, context.evidence,
    context.transfers, context.posEvidence, context.cashier, context.creationReason,
    asAdmin, manager, focusDraftId,
  ]);

  useEffect(() => {
    if (discardedRef.current || submittedRef.current || !userId || !existingCashRows.length) return;
    const draft = (focusDraftId
      ? existingCashRows.find((row) => row.id === focusDraftId)
      : existingCashRows.find((row) => row.status === 'Borrador' && row.created_by === userId)
    ) as (typeof existingCashRows[0] & {
      branch?: string;
      date?: string;
      shift?: string;
      card?: number;
      notes?: string;
      cashier: string;
      creation_reason?: string;
      evidence?: string | null;
      card_evidence?: string[] | null;
      transfer_evidence?: string[] | null;
      transfer_reviews?: Array<{ evidenceId: string; declaredCents?: number | null; label?: string | null }> | null;
      pos_evidence?: string | null;
      pos_evidence_extra?: string[] | null;
      notes_evidence?: string[] | null;
      denominations?: Record<string, number> | null;
    }) | undefined;

    if (!draft || draft.status !== 'Borrador' || restoredIdRef.current === draft.id) return;
    const canOpen = draft.created_by === userId || role === 'superadmin';
    if (!canOpen) return;

    restoredIdRef.current = draft.id;
    setDraftId(draft.id);
    draftIdRef.current = draft.id;

    if (onRestoreDraft) {
      onRestoreDraft({
        id: draft.id,
        branch: draft.branch || '',
        date: draft.date || '',
        shift: draft.shift || '',
        card: String(Math.round((draft.card || 0) / 100)),
        notes: draft.notes || '',
        cashier: draft.cashier,
        creationReason: draft.creation_reason || '',
        evidence: [draft.evidence, ...(draft.card_evidence || [])].filter((id): id is string => Boolean(id)),
        transfers: draft.transfer_evidence || [],
        transferItems: (draft.transfer_reviews || []).map((row) => ({
          id: row.evidenceId,
          amount: row.declaredCents ? String(Math.round(row.declaredCents / 100)) : '',
          label: row.label === 'decoracion' ? 'decoracion' as const : '' as const,
        })),
        posEvidence: [draft.pos_evidence, ...(draft.pos_evidence_extra || [])].filter((id): id is string => Boolean(id)),
        notesEvidence: draft.notes_evidence || [],
        denoms: draft.denominations || {},
      });
    }
  }, [existingCashRows, userId, role, focusDraftId, onRestoreDraft]);

  useEffect(() => {
    pageAlive.current = true;
    return () => {
      pageAlive.current = false;
      manager.cancel();
    };
  }, [manager]);

  const saveLocalDraft = useCallback((payload: Omit<CashDraftPayload, 'id'> & { id?: string }) => {
    if (!userId || discardedRef.current || submittedRef.current) return;
    writeLocalDraft(userId, { ...payload, id: payload.id || draftIdRef.current });
  }, [userId]);

  const markSubmitted = useCallback(() => {
    submittedRef.current = true;
    discardedRef.current = true;
    manager.cancel();
  }, [manager]);

  const discardDraft = useCallback(async () => {
    discardedRef.current = true;
    manager.cancel();
    if (userId) clearLocalDraft(userId);
    await manager.settled();
    const id = draftIdRef.current;
    if (id) {
      if (dayId && id === dayId) await cashClosingService.deleteSegmentDraft(id);
      else await cashClosingService.deleteDraft(id);
      draftIdRef.current = '';
    }
    await queryClient.invalidateQueries({ queryKey: queryKeys.cash });
    await queryClient.invalidateQueries({ queryKey: queryKeys.cashDrafts });
  }, [userId, queryClient, manager, dayId]);

  return {
    draftId,
    draftState,
    saveLocalDraft,
    markSubmitted,
    discardDraft,
  };
}
