import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CashClosing } from '@/types';
import { cashClosingService } from '@/services/cashClosingService';
import { queryKeys } from '@/app/queryClient';
import { CurrencyInput } from '@/components/CurrencyInput';
import { DateInput } from '@/components/DateInput';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { centsFromCOP, formatCOP, parseCOPInput } from '@/utils/money';
import { useToast } from '@/context/ToastContext';
import { fieldLabel, formatCorrectionValue } from '@/utils/correctionFields';
import { DenominationCounter } from '@/features/cuadres/creation/DenominationCounter';
import { orderedArqueos, segmentAsCash } from '@/utils/dayView';
import { ArqueoSelect } from '@/features/cuadres/corrections/ArqueoSelect';

interface AdminDirectCorrectionProps {
  cash: CashClosing;
  dateOnly?: boolean;
  reviewMode?: boolean;
  onDone?: () => void;
  /** Arqueo abierto en el detalle; si no hay, se propone el cierre. */
  segmentId?: string | undefined;
}

function copFromCents(cents: number | null | undefined): string {
  if (cents == null) return '';
  return String(Math.round(cents / 100));
}

function centsOf(raw: string): number {
  return centsFromCOP(parseCOPInput(raw) || 0);
}

export function AdminDirectCorrection(props: AdminDirectCorrectionProps) {
  const arqueos = orderedArqueos(props.cash.segments ?? []);
  const [segmentId, setSegmentId] = useState(props.segmentId ?? arqueos[arqueos.length - 1]?.id ?? '');
  const segment = arqueos.find((row) => row.id === segmentId) ?? arqueos[0];
  if (props.dateOnly || !segment) return <DirectCorrectionForm {...props} segmentId={undefined} />;
  return (
    <div className="stack">
      <ArqueoSelect arqueos={arqueos} value={segment.id} onChange={setSegmentId} />
      <DirectCorrectionForm key={segment.id} {...props} cash={segmentAsCash(props.cash, segment)} segmentId={segment.id} />
    </div>
  );
}

function DirectCorrectionForm({ cash, dateOnly = false, reviewMode = false, onDone, segmentId }: AdminDirectCorrectionProps) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [date, setDate] = useState(cash.date);
  const [cashValue, setCashValue] = useState(copFromCents(cash.cash));
  const [denominations, setDenominations] = useState<Record<string, number>>(cash.denominations || {});
  const [card, setCard] = useState(copFromCents(cash.card));
  const [transfer, setTransfer] = useState(copFromCents(cash.transfer));
  const [sales, setSales] = useState(copFromCents(cash.sales));
  const [notes, setNotes] = useState(cash.notes || '');
  const [reason, setReason] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [error, setError] = useState('');

  const denominationsChanged = JSON.stringify(denominations) !== JSON.stringify(cash.denominations || {});
  const salesEditable = !reviewMode || cash.sales != null;
  const changes: Array<{ field: string; value: string | Record<string, number> }> = [];
  if (!reviewMode && date !== cash.date) changes.push({ field: 'date', value: date });
  if (!dateOnly && !reviewMode && centsOf(cashValue) !== cash.cash) changes.push({ field: 'cash', value: cashValue });
  if (reviewMode && denominationsChanged) changes.push({ field: 'denominations', value: denominations });
  if (!dateOnly && centsOf(card) !== cash.card) changes.push({ field: 'card', value: card });
  if (!dateOnly && centsOf(transfer) !== cash.transfer) changes.push({ field: 'transfer', value: transfer });
  if (!dateOnly && salesEditable && sales.trim() && centsOf(sales) !== (cash.sales || 0)) changes.push({ field: 'sales', value: sales });
  if (!dateOnly && notes.trim() !== (cash.notes || '').trim()) changes.push({ field: 'notes', value: notes.trim() });

  const mutation = useMutation({
    mutationFn: () => cashClosingService.adminCorrect(cash.id, {
      version: cash.version,
      reason,
      confirm: true,
      changes,
      ...(segmentId ? { segment_id: segmentId } : {}),
    }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.cash });
      await queryClient.invalidateQueries({ queryKey: queryKeys.cashDetail(cash.id) });
      push(dateOnly ? 'Fecha del cuadre actualizada.' : 'Valores del cuadre actualizados.');
      setConfirmOpen(false);
      setReason('');
      onDone?.();
    },
    onError: (err: Error) => {
      setError(err.message);
      setConfirmOpen(false);
    },
  });

  if (dateOnly) {
    return (
      <>
        <DateInput label="Fecha del cuadre" value={date} onChange={(event) => setDate(event.target.value)} />
        <label className="field">
          Motivo
          <textarea required maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>
        {error ? <div className="error">{error}</div> : null}
        <div className="actions">
          <button type="button" className="btn btn-secondary" onClick={() => onDone?.()} disabled={mutation.isPending}>Cancelar</button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={!reason.trim() || !changes.length || mutation.isPending}
            onClick={() => { setError(''); mutation.mutate(); }}
          >
            {mutation.isPending ? 'Guardando…' : 'Guardar fecha'}
          </button>
        </div>
      </>
    );
  }

  return (
    <div className="stack">
      <p className="help">{reviewMode
        ? 'El cambio queda registrado con el valor anterior, el nuevo, quién lo hizo y el motivo.'
        : 'Puedes cambiar los valores y la fecha. En un cuadre confirmado o anulado solo se mueve la fecha.'}</p>
      {reviewMode ? null : <DateInput label="Fecha del cuadre" value={date} onChange={(event) => setDate(event.target.value)} />}
      {reviewMode ? <DenominationCounter values={denominations} onChange={setDenominations} /> : null}
      <div className="form-grid">
        {reviewMode ? null : <CurrencyInput label="Efectivo (COP)" value={cashValue} onChange={(event) => setCashValue(event.target.value)} help={`Actual: ${formatCOP(cash.cash)}`} />}
        <CurrencyInput label="Datáfono (COP)" value={card} onChange={(event) => setCard(event.target.value)} help={`Actual: ${formatCOP(cash.card)}`} />
        <CurrencyInput label="Transferencias (COP)" value={transfer} onChange={(event) => setTransfer(event.target.value)} help={`Actual: ${formatCOP(cash.transfer)}`} />
        {salesEditable ? <CurrencyInput label="Venta del POS (COP)" value={sales} onChange={(event) => setSales(event.target.value)} help={cash.sales == null ? 'Aún no hay venta registrada.' : `Actual: ${formatCOP(cash.sales)}`} /> : null}
      </div>
      <label className="field">
        Notas del reporte
        <textarea maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </label>
      <label className="field">
        Motivo
        <textarea required maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} />
      </label>
      {error ? <div className="error">{error}</div> : null}
      <button
        type="button"
        className="btn btn-secondary"
        disabled={!reason.trim() || !changes.length}
        onClick={() => { setError(''); setConfirmOpen(true); }}
      >
        Guardar valores
      </button>
      <ConfirmDialog
        open={confirmOpen}
        title="Confirmar corrección"
        message="Se guardan los valores nuevos. El original queda en la auditoría del cuadre."
        confirmLabel="Guardar corrección"
        busy={mutation.isPending}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => mutation.mutate()}
      />
    </div>
  );
}

export function CorrectionCompareTable({ cash }: { cash: CashClosing }) {
  const rows = cash.field_corrections || [];
  if (!rows.length) return null;
  return (
    <section className="section-card">
      <header className="section-head">
        <div>
          <h2>Cuadre corregido</h2>
          <p className="lead">Corregido por administrador · {rows.length} corrección{rows.length === 1 ? '' : 'es'}.</p>
        </div>
      </header>
      <div className="table-wrap">
        <table className="data">
          <thead>
            <tr>
              <th>Campo</th>
              <th>Reportado originalmente</th>
              <th>Corregido</th>
              <th>Responsable</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td data-label="Campo">{fieldLabel(row.field)}</td>
                <td data-label="Original">{formatCorrectionValue(row.field, row.original_value)}</td>
                <td data-label="Corregido">{formatCorrectionValue(row.field, row.corrected_value)}</td>
                <td data-label="Responsable">{row.actor_role}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
