import { useEffect, useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CashClosing } from '@/types';
import { Modal } from '@/components/Modal';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { cashClosingService } from '@/services/cashClosingService';
import { invalidateKeys, correctionMutationKeys } from '@/app/queryInvalidation';
import {
  CORRECTION_FIELDS,
  CORRECTION_REASONS,
  selectableCorrectionFields,
  type CorrectionFieldDef,
  type CorrectionOwner,
} from '@/utils/correctionFields';
import { nameOf } from '@/utils/names';
import { ROLE_LABELS } from '@/utils/roles';
import { useToast } from '@/context/ToastContext';
import { orderedArqueos } from '@/utils/dayView';
import { ArqueoSelect } from '@/features/cuadres/corrections/ArqueoSelect';

interface RequestCorrectionModalProps {
  cash: CashClosing;
  origin: 'admin' | 'treasury';
  open: boolean;
  onClose: () => void;
  users: Array<{ id: string; name: string }>;
  /** Arqueo abierto en el detalle; si no hay, se propone el cierre. */
  segmentId?: string | undefined;
}

export function RequestCorrectionModal({ cash, origin, open, onClose, users, segmentId }: RequestCorrectionModalProps) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const arqueos = orderedArqueos(cash.segments ?? []);
  const defaultSegment = segmentId ?? arqueos[arqueos.length - 1]?.id ?? '';
  const [segment, setSegment] = useState(defaultSegment);
  const [assigneeType, setAssigneeType] = useState<CorrectionOwner>(origin === 'admin' ? 'cashier' : 'cashier');
  const [reason, setReason] = useState(CORRECTION_REASONS[0]);
  const [fields, setFields] = useState<string[]>([]);
  const [explanation, setExplanation] = useState('');
  const [dueAt, setDueAt] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setSegment(defaultSegment);
      return;
    }
    setAssigneeType(origin === 'admin' ? 'cashier' : 'cashier');
    setReason(CORRECTION_REASONS[0]);
    setFields([]);
    setExplanation('');
    setDueAt('');
    setConfirmOpen(false);
    setError('');
  }, [open, origin, defaultSegment]);
  const cashierName = nameOf(users, cash.cashier);
  const adminName = nameOf(users, cash.reviewer || '') || ROLE_LABELS.administrador;
  const assigneeName = assigneeType === 'cashier' ? cashierName : adminName;
  const visibleFields = selectableCorrectionFields(origin === 'admin' ? 'cashier' : assigneeType);

  const mutation = useMutation({
    mutationFn: () => cashClosingService.requestCorrection(cash.id, {
      assignee_type: assigneeType,
      reason,
      fields,
      explanation,
      due_at: dueAt || undefined,
      version: cash.version,
      ...(arqueos.length && segment ? { segment_id: segment } : {}),
    }),
    onSuccess: async () => {
      await invalidateKeys(queryClient, correctionMutationKeys(cash.id));
      push('Solicitud de corrección enviada.');
      setConfirmOpen(false);
      onClose();
    },
    onError: (err: Error) => {
      setError(err.message);
      setConfirmOpen(false);
    },
  });

  const preview = useMemo(
    () => `Se enviará esta solicitud de corrección a ${assigneeName}. El cuadre no podrá confirmarse hasta que la solicitud sea resuelta.`,
    [assigneeName],
  );

  function selectAssignee(next: CorrectionOwner) {
    setAssigneeType(next);
    setFields((current) => current.filter((id) => CORRECTION_FIELDS.find((field) => field.id === id)?.owner === next));
  }

  function toggle(id: string, checked: boolean) {
    setFields((current) => (checked ? [...current, id] : current.filter((fieldId) => fieldId !== id)));
  }

  return (
    <>
      <Modal open={open} title="Solicitar corrección" onClose={onClose}>
        <form className="stack correction-modal" onSubmit={(event) => { event.preventDefault(); setError(''); setConfirmOpen(true); }}>
          {origin === 'treasury' ? (
            <div className="stack">
              <p className="block-title">Quién debe corregir</p>
              <div className="choice-grid">
                <button
                  type="button"
                  className={`choice-card ${assigneeType === 'cashier' ? 'selected' : ''}`}
                  onClick={() => selectAssignee('cashier')}
                >
                  <strong>Cajero</strong>
                  <small>{cashierName} · efectivo, datáfono, transferencias, gastos o tirilla</small>
                </button>
                <button
                  type="button"
                  className={`choice-card ${assigneeType === 'admin' ? 'selected' : ''}`}
                  onClick={() => selectAssignee('admin')}
                >
                  <strong>Administrador de sede</strong>
                  <small>{adminName} · solo venta del POS o evidencia de venta del sistema</small>
                </button>
              </div>
            </div>
          ) : (
            <p className="help">El administrador solicita la corrección al cajero. No puede cambiar la venta del sistema desde aquí.</p>
          )}
          <ArqueoSelect arqueos={arqueos} value={segment} onChange={setSegment} />
          <label className="field">
            Motivo
            <select value={reason} onChange={(event) => setReason(event.target.value as typeof reason)}>
              {CORRECTION_REASONS.map((item) => <option key={item} value={item}>{item}</option>)}
            </select>
          </label>
          <FieldPickList
            title={assigneeType === 'admin' ? 'Qué puede corregir el administrador' : 'Qué puede corregir el cajero'}
            fields={visibleFields}
            selected={fields}
            onToggle={toggle}
          />
          <label className="field">
            Explicación
            <textarea required maxLength={1000} value={explanation} onChange={(event) => setExplanation(event.target.value)} />
          </label>
          <label className="field">
            Fecha límite (opcional)
            <input type="date" value={dueAt} onChange={(event) => setDueAt(event.target.value)} />
          </label>
          <aside className="note-block"><small>Vista previa</small><p>{preview}</p></aside>
          {error ? <div className="error">{error}</div> : null}
          <div className="actions">
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={!fields.length || !explanation.trim()}>Enviar solicitud de corrección</button>
          </div>
        </form>
      </Modal>
      <ConfirmDialog
        open={confirmOpen}
        title="Enviar solicitud"
        message={preview}
        confirmLabel="Enviar"
        busy={mutation.isPending}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => mutation.mutate()}
      />
    </>
  );
}

function FieldPickList({
  title,
  fields,
  selected,
  onToggle,
}: {
  title: string;
  fields: CorrectionFieldDef[];
  selected: string[];
  onToggle: (id: string, checked: boolean) => void;
}) {
  return (
    <div className="stack">
      <p className="block-title">{title}</p>
      <div className="correction-options">
        {fields.map((field) => (
          <label key={field.id} className={`correction-option ${selected.includes(field.id) ? 'selected' : ''}`}>
            <input
              type="checkbox"
              checked={selected.includes(field.id)}
              onChange={(event) => onToggle(field.id, event.target.checked)}
            />
            <span>
              <strong>{field.label}</strong>
              <small>{field.hint || 'Corregir este dato.'}</small>
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}
