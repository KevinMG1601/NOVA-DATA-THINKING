import type { Shift } from '@/types';
import { ALL_DAY_SHIFT } from '@/types';
import { parseCOPInput } from '@/utils/money';
import type { TransferCaptureItem } from './transferItems';

export interface StepValidationContext {
  duplicate: boolean;
  shift: Shift;
  evidence: string[];
  transferItems: Array<Pick<TransferCaptureItem, 'amount'>>;
  posEvidence: string[];
}

export function validateStep(index: number, ctx: StepValidationContext): string {
  if (index === 0 && ctx.duplicate) {
    return ctx.shift === ALL_DAY_SHIFT
      ? 'Ya existe un cuadre tuyo ese día. Todo el día solo si no hay mañana ni noche.'
      : 'Ya existe un cuadre tuyo para esta sede, fecha y jornada.';
  }
  if (index === 1 && ctx.evidence.length === 0) {
    return 'Sube al menos una foto del cierre de datáfono.';
  }
  if (index === 2 && ctx.transferItems.some((item) => (parseCOPInput(item.amount) || 0) <= 0)) {
    return 'Escribe el valor de cada una de las transferencias.';
  }
  if (index === 3 && !ctx.posEvidence[0]) {
    return 'Sube la foto de la tirilla de cierre del POS.';
  }
  return '';
}

export function findBlockingValidation(ctx: StepValidationContext): string | undefined {
  return [0, 1, 2, 3].map((i) => validateStep(i, ctx)).find(Boolean);
}

export interface DraftSavePayload {
  id?: string;
  branch: string;
  date: string;
  shift: string;
  cashier?: string;
  creation_reason?: string;
  card: string;
  transfer: string;
  notes: string;
  notes_evidence?: string[];
  denominations: Record<string, number>;
  evidence?: string;
  card_evidence?: string[];
  transfer_evidence: string[];
  transfer_items?: Array<{ id: string; amount: string; label: string | null }>;
  pos_evidence?: string;
}

export interface DraftBuildContext {
  draftId: string;
  branch: string;
  date: string;
  shift: string;
  cashier: string;
  creationReason: string;
  card: string;
  transfer: string;
  notes: string;
  notesEvidence?: string[];
  denoms: Record<string, number>;
  evidence: string[];
  transfers: string[];
  transferItems?: TransferCaptureItem[];
  posEvidence: string[];
  asAdmin: boolean;
}

export function buildDraftPayload(ctx: DraftBuildContext): DraftSavePayload {
  return {
    id: ctx.draftId || undefined,
    branch: ctx.branch,
    date: ctx.date,
    shift: ctx.shift,
    cashier: ctx.asAdmin ? ctx.cashier : undefined,
    creation_reason: ctx.asAdmin ? ctx.creationReason : undefined,
    card: ctx.card,
    transfer: ctx.transfer,
    notes: ctx.notes,
    notes_evidence: ctx.notesEvidence ?? [],
    denominations: ctx.denoms,
    evidence: ctx.evidence[0],
    card_evidence: ctx.evidence.slice(1),
    transfer_evidence: ctx.transfers,
    transfer_items: transferItemPayload(ctx.transferItems) ?? [],
    pos_evidence: ctx.posEvidence[0],
  };
}

function transferItemPayload(items?: TransferCaptureItem[]) {
  if (!items) return undefined;
  return items.map((item) => ({
    id: item.id,
    amount: item.amount || '0',
    label: item.label || null,
  }));
}

export interface SubmitBuildContext {
  branch: string;
  date: string;
  shift: string;
  cashCOP: number;
  card: string;
  transfer: string;
  notes: string;
  notesEvidence?: string[];
  evidence: string[];
  transfers: string[];
  transferItems?: TransferCaptureItem[];
  posEvidence: string[];
  denoms: Record<string, number>;
  cashier: string;
  creationReason: string;
  asAdmin: boolean;
  draftId: string;
  tramo?: 'arqueo' | 'cierre';
  timeLabel?: string;
  devoluciones?: Array<{ id: string; amount: string; reason: string }>;
  expenseIds?: string[];
}

export interface SubmitPayload {
  branch: string;
  date: string;
  shift: string;
  cash: number;
  card: string;
  transfer: string;
  notes: string;
  notes_evidence?: string[];
  evidence: string;
  card_evidence: string[];
  pos_evidence: string;
  transfer_evidence: string[];
  transfer_items?: Array<{ id: string; amount: string; label: string | null }>;
  denominations: Record<string, number>;
  cashier?: string;
  creation_reason?: string;
  draft_id?: string;
  devoluciones?: Array<{ id: string; amount: string; reason: string }>;
  expense_ids?: string[];
  tramo?: 'arqueo' | 'cierre';
  time_label?: string;
}

export function buildSubmitPayload(ctx: SubmitBuildContext): SubmitPayload {
  return {
    branch: ctx.branch,
    date: ctx.date,
    shift: ctx.shift,
    cash: ctx.cashCOP,
    card: ctx.card,
    transfer: ctx.transfer,
    notes: ctx.notes,
    notes_evidence: ctx.notesEvidence ?? [],
    evidence: ctx.evidence[0] || '',
    card_evidence: ctx.evidence.slice(1),
    pos_evidence: ctx.posEvidence[0] || '',
    transfer_evidence: ctx.transfers,
    transfer_items: transferItemPayload(ctx.transferItems) ?? [],
    denominations: ctx.denoms,
    cashier: ctx.asAdmin ? ctx.cashier : undefined,
    creation_reason: ctx.asAdmin ? ctx.creationReason : undefined,
    draft_id: ctx.draftId || undefined,
    devoluciones: (ctx.devoluciones ?? [])
      .filter((d) => (parseCOPInput(d.amount) || 0) > 0)
      .map((d) => ({ id: d.id, amount: d.amount, reason: d.reason })),
    ...(ctx.expenseIds ? { expense_ids: ctx.expenseIds } : {}),
    ...(ctx.tramo ? { tramo: ctx.tramo } : {}),
    ...(ctx.tramo && ctx.timeLabel ? { time_label: ctx.timeLabel } : {}),
  };
}

export type DraftState = 'idle' | 'saving' | 'saved' | 'error';

export interface DraftSaveManager {
  generation: number;
  cancel: () => void;
  settled: () => Promise<void>;
  schedule: (
    save: () => Promise<{ id: string }>,
    onSuccess: (id: string, gen: number) => void,
    onError: (gen: number) => void,
  ) => void;
}

export function createDraftSaveManager(
  debounceMs: number,
  onStateChange: (state: DraftState) => void,
): DraftSaveManager {
  let generation = 0;
  let timerId: ReturnType<typeof setTimeout> | null = null;
  let pending: Promise<void> = Promise.resolve();

  function track(work: Promise<unknown>) {
    const done = work.then(() => undefined, () => undefined);
    pending = pending.then(() => done);
  }

  function cancel() {
    generation += 1;
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
  }

  function schedule(
    save: () => Promise<{ id: string }>,
    onSuccess: (id: string, gen: number) => void,
    onError: (gen: number) => void,
  ) {
    const gen = ++generation;
    if (timerId !== null) {
      clearTimeout(timerId);
    }
    timerId = setTimeout(() => {
      timerId = null;
      if (gen !== generation) return;
      onStateChange('saving');
      const work = save()
        .then((row) => {
          if (gen === generation) {
            onStateChange('saved');
          }
          onSuccess(row.id, gen);
        })
        .catch(() => {
          if (gen === generation) {
            onStateChange('error');
          }
          onError(gen);
        });
      track(work);
    }, debounceMs);
  }

  return {
    get generation() {
      return generation;
    },
    cancel,
    settled: () => pending,
    schedule,
  };
}
