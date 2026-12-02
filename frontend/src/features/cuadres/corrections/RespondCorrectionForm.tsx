import { useMemo, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CASH_CONFIRMED, DENOMINATIONS, MAX_EVIDENCE_MB, type ExpenseShift } from '@/types';
import type { CashClosing, CorrectionRequest } from '@/types';
import { cashClosingService } from '@/services/cashClosingService';
import { expenseService } from '@/services/expenseService';
import { queryKeys } from '@/app/queryClient';
import { correctionIncludes, fieldLabel } from '@/utils/correctionFields';
import { CurrencyInput } from '@/components/CurrencyInput';
import { EvidenceUploader } from '@/components/EvidenceUploader';
import { EvidenceGallery } from '@/components/EvidenceGallery';
import { formatCOP } from '@/utils/money';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { useToast } from '@/context/ToastContext';
import { useAuth } from '@/context/AuthContext';
import { useCashPhotoLimits } from '@/hooks/useCashPhotoLimits';
import { DenominationCounter } from '@/features/cuadres/creation/DenominationCounter';
import { LinkedExpenses } from '@/features/cuadres/gastos/LinkedExpenses';
import { ExpenseForm } from '@/features/gastos/ExpenseForm';
import { Modal } from '@/components/Modal';
import { orderedArqueos, segmentAsCash } from '@/utils/dayView';
import { ArqueoSelect } from '@/features/cuadres/corrections/ArqueoSelect';

interface RespondCorrectionFormProps {
  cash: CashClosing;
  requests: CorrectionRequest[];
}

function photoIds(...groups: Array<string | null | undefined | string[]>): string[] {
  return groups.flatMap((group) => (Array.isArray(group) ? group : [group])).filter((id): id is string => Boolean(id));
}

function openFor(requests: CorrectionRequest[], userId: string | undefined, role: string | null | undefined) {
  return requests.filter((row) => ['Abierta', 'Leída'].includes(row.status) && (row.assignee_id === userId || role === 'superadmin'));
}

export function RespondCorrectionForm({ cash, requests }: RespondCorrectionFormProps) {
  const { profile, role } = useAuth();
  const arqueos = orderedArqueos(cash.segments ?? []);
  const mine = openFor(requests, profile?.id, role);
  const pointed = arqueos.filter((row) => mine.some((request) => request.segment_id === row.id)).map((row) => row.id);
  const choices = pointed.length ? pointed : arqueos.map((row) => row.id);
  const [segmentId, setSegmentId] = useState(choices[0] ?? '');
  const segment = arqueos.find((row) => row.id === segmentId && choices.includes(row.id)) ?? arqueos.find((row) => row.id === choices[0]);
  if (!segment) return <RespondForm cash={cash} requests={requests} />;
  return (
    <RespondForm
      key={segment.id}
      cash={segmentAsCash(cash, segment)}
      requests={requests.filter((row) => !row.segment_id || row.segment_id === segment.id)}
      segmentId={segment.id}
      expenseIds={segment.expense_ids ?? []}
      picker={<ArqueoSelect arqueos={arqueos} only={choices} value={segment.id} onChange={setSegmentId} />}
    />
  );
}

function RespondForm({ cash, requests, segmentId, expenseIds, picker }: RespondCorrectionFormProps & {
  segmentId?: string;
  expenseIds?: string[];
  picker?: ReactNode;
}) {
  const { profile, role } = useAuth();
  const limits = useCashPhotoLimits();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const mine = openFor(requests, profile?.id, role);
  const fields = [...new Set(mine.flatMap((row) => row.fields))];
  const hasCash = correctionIncludes(fields, 'cash');
  const hasCard = correctionIncludes(fields, 'card');
  const hasTransfer = correctionIncludes(fields, 'transfer');
  const hasExpenses = correctionIncludes(fields, 'expenses');
  const hasPos = correctionIncludes(fields, 'pos_evidence');
  const hasSales = fields.includes('sales');
  const hasSalesEvidence = fields.includes('sales_evidence');
  const hasNotes = fields.includes('notes');
  const [comment, setComment] = useState('');
  const [card, setCard] = useState(String(Math.round(cash.card / 100)));
  const [transfer, setTransfer] = useState(String(Math.round(cash.transfer / 100)));
  const [notes, setNotes] = useState(cash.notes || '');
  const [reviewNotes, setReviewNotes] = useState(cash.review_notes || '');
  const [sales, setSales] = useState(cash.sales != null ? String(Math.round(cash.sales / 100)) : '');
  const [cardEvidence, setCardEvidence] = useState<string[]>([]);
  const [transfers, setTransfers] = useState<string[]>([]);
  const [posEvidence, setPosEvidence] = useState<string[]>([]);
  const [salesEvidence, setSalesEvidence] = useState<string[]>([]);
  const [notesEvidence, setNotesEvidence] = useState<string[]>([]);
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<string | null>(null);
  const [expenseAmount, setExpenseAmount] = useState('');
  const [expenseReason, setExpenseReason] = useState('');
  const [expenseMerchant, setExpenseMerchant] = useState('');
  const [expenseToDelete, setExpenseToDelete] = useState<string | null>(null);
  const expensesOpen = cash.status !== CASH_CONFIRMED;
  const [error, setError] = useState('');
  const [denoms, setDenoms] = useState<Record<string, number>>(() => {
    const current = cash.denominations || {};
    return Object.fromEntries(DENOMINATIONS.map((value) => [String(value), Number(current[String(value)] || 0)]));
  });
  const expensesQuery = useQuery({ queryKey: queryKeys.expenses, queryFn: expenseService.list, enabled: hasExpenses });
  const linkedExpenses = useMemo(
    () => (expensesQuery.data || []).filter((item) => item.cash_id === cash.id && (!expenseIds || expenseIds.includes(item.id))),
    [expensesQuery.data, cash.id, expenseIds],
  );
  const existingCard = photoIds(cash.evidence, cash.card_evidence);
  const existingTransfers = photoIds(cash.transfer_evidence);
  const remainingTransfers = Math.max(0, limits.transfer - existingTransfers.length);
  const remainingCard = Math.max(0, limits.card - existingCard.length);
  const existingNotesEvidence = photoIds(cash.notes_evidence);
  const remainingNotesEvidence = Math.max(0, limits.notes - existingNotesEvidence.length);
  const existingPos = photoIds(cash.pos_evidence, cash.pos_evidence_extra);
  const expenseShift: ExpenseShift = cash.shift === 'Noche' ? 'Noche' : 'Mañana';

  const saveExpense = useMutation({
    mutationFn: () => {
      if (!editingExpense) throw new Error('Selecciona un gasto.');
      return expenseService.update(editingExpense, { amount: expenseAmount, reason: expenseReason, merchant: expenseMerchant });
    },
    onSuccess: async () => {
      setEditingExpense(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.expenses });
      await queryClient.invalidateQueries({ queryKey: queryKeys.cashDetail(cash.id) });
      push('Gasto actualizado.');
    },
    onError: (err: Error) => setError(err.message),
  });
  const removeExpense = useMutation({
    mutationFn: (id: string) => expenseService.remove(id),
    onSuccess: async () => {
      setExpenseToDelete(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.expenses });
      await queryClient.invalidateQueries({ queryKey: queryKeys.cashDetail(cash.id) });
      push('Gasto eliminado.');
    },
    onError: (err: Error) => setError(err.message),
  });
  const mutation = useMutation({
    mutationFn: () => cashClosingService.respondCorrection(cash.id, {
      version: cash.version,
      response_comment: comment,
      denominations: hasCash ? denoms : undefined,
      card: hasCard ? card : undefined,
      transfer: hasTransfer ? transfer : undefined,
      notes: hasNotes ? notes : undefined,
      notes_evidence: hasNotes ? notesEvidence : undefined,
      review_notes: fields.includes('review_notes') ? reviewNotes : undefined,
      sales: hasSales ? sales : undefined,
      sales_evidence: hasSalesEvidence ? salesEvidence[0] : undefined,
      card_evidence: hasCard ? cardEvidence : undefined,
      transfer_evidence: hasTransfer ? transfers : undefined,
      pos_evidence_extra: hasPos ? posEvidence : undefined,
      segment_id: segmentId,
    }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.cashDetail(cash.id) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.expenses });
      await queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
      push('Corrección enviada.');
    },
    onError: (err: Error) => setError(err.message),
  });

  function sendCorrection() {
    if (!comment.trim()) {
      setError('Escribe un comentario para enviar la corrección.');
      return;
    }
    setError('');
    mutation.mutate();
  }

  if (!mine.length) return null;

  return (
    <>
    <form className="section-card stack" noValidate onSubmit={(event) => { event.preventDefault(); sendCorrection(); }}>
      <header className="section-head">
        <div>
          <h2>Responder corrección</h2>
          <p className="lead">Puedes enviar con el comentario. Si quieres, ajusta el dato pedido. Lo que no cambies se conserva.</p>
        </div>
      </header>
      {picker}
      {mine.map((row) => (
        <aside className="note-block" key={row.id}>
          <small>{row.requester_role} · {row.reason}</small>
          <p>{row.explanation}</p>
          <p className="help">Campos: {row.fields.map(fieldLabel).join(', ')}</p>
        </aside>
      ))}

      {hasCash ? (
        <section className="stack">
          <h3>Efectivo</h3>
          <p className="help">Cambia la cantidad de billetes o monedas. El total se recalcula con el conteo.</p>
          <DenominationCounter values={denoms} onChange={setDenoms} />
        </section>
      ) : null}

      {hasCard ? (
        <section className="stack">
          <h3>Datáfono</h3>
          <CurrencyInput
            label="Valor datáfono (COP)"
            value={card}
            onChange={(event) => setCard(event.target.value)}
            help={`Reportado originalmente: ${formatCOP(Number(mine[0]?.previous_values.card ?? cash.card))}`}
          />
          {existingCard.length ? (
            <div>
              <p className="help">Evidencias ya enviadas. No se pueden eliminar.</p>
              <EvidenceGallery items={existingCard.map((id, index) => ({ id, label: `Datáfono ${index + 1}`, at: cash.created_at }))} />
            </div>
          ) : null}
          {remainingCard > 0 ? (
          <EvidenceUploader
            label="Agregar evidencia de datáfono"
            branch={cash.branch}
            dropzone
            capture
            multiple
            maxFiles={remainingCard}
            accept="image/png,image/jpeg"
            onChange={setCardEvidence}
            help={`Opcional. Hasta ${remainingCard} fotos nuevas · ${MAX_EVIDENCE_MB} MB. Las anteriores se conservan.`}
          />
          ) : (
            <p className="help">Este cuadre ya tiene el máximo de {limits.card} fotos de datáfono.</p>
          )}
        </section>
      ) : null}

      {hasTransfer ? (
        <section className="stack">
          <h3>Transferencias</h3>
          <CurrencyInput
            label="Valor transferencias (COP)"
            value={transfer}
            onChange={(event) => setTransfer(event.target.value)}
            help={`Reportado originalmente: ${formatCOP(Number(mine[0]?.previous_values.transfer ?? cash.transfer))}`}
          />
          {existingTransfers.length ? (
            <div>
              <p className="help">Comprobantes ya enviados. No se pueden eliminar.</p>
              <EvidenceGallery items={existingTransfers.map((id, index) => ({ id, label: `Transferencia ${index + 1}`, at: cash.created_at }))} />
            </div>
          ) : null}
          {remainingTransfers > 0 ? (
            <EvidenceUploader
              label="Agregar comprobantes"
              branch={cash.branch}
              dropzone
              capture
              multiple
              maxFiles={remainingTransfers}
              accept="image/png,image/jpeg"
              onChange={setTransfers}
              help={`Opcional. Hasta ${remainingTransfers} fotos nuevas · ${MAX_EVIDENCE_MB} MB. El cuadre no puede pasar de ${limits.transfer} en total.`}
            />
          ) : (
            <p className="help">Este cuadre ya tiene el máximo de {limits.transfer} fotos de transferencias.</p>
          )}
        </section>
      ) : null}

      {hasExpenses ? (
        <section className="stack">
          <h3>Gastos</h3>
          <p className="help">Editar, eliminar o agregar un gasto es opcional. El cuadre se envía con los gastos que ya tiene.</p>
          <LinkedExpenses
            expenses={linkedExpenses}
            historicalCents={cash.expenses}
            onEdit={expensesOpen ? (expense) => { setEditingExpense(expense.id); setExpenseAmount(String(Math.round(expense.amount_cents / 100))); setExpenseReason(expense.reason); setExpenseMerchant(expense.merchant); } : undefined}
            onDelete={expensesOpen ? (expense) => setExpenseToDelete(expense.id) : undefined}
          />
          {editingExpense ? (
            <div className="stack">
              <CurrencyInput label="Valor (COP)" value={expenseAmount} onChange={(event) => setExpenseAmount(event.target.value)} />
              <label className="field">Motivo<input value={expenseReason} onChange={(event) => setExpenseReason(event.target.value)} /></label>
              <label className="field">Lugar de compra<input value={expenseMerchant} onChange={(event) => setExpenseMerchant(event.target.value)} /></label>
              <div className="actions">
                <button type="button" className="btn btn-secondary" onClick={() => setEditingExpense(null)}>Cancelar</button>
                <button type="button" className="btn btn-primary" disabled={saveExpense.isPending} onClick={() => saveExpense.mutate()}>Guardar gasto</button>
              </div>
            </div>
          ) : null}
          <button type="button" className="btn btn-secondary" onClick={() => setExpenseOpen(true)}>Agregar gasto</button>
        </section>
      ) : null}

      {hasPos ? (
        <section className="stack">
          <h3>Tirilla de reporte</h3>
          {existingPos.length ? (
            <div>
              <p className="help">Tirilla ya enviada. No se puede eliminar.</p>
              <EvidenceGallery items={existingPos.map((id, index) => ({ id, label: existingPos.length > 1 ? `Tirilla ${index + 1}` : 'Tirilla de cierre POS', at: cash.created_at }))} />
            </div>
          ) : null}
          <EvidenceUploader
            label="Agregar tirilla"
            branch={cash.branch}
            dropzone
            capture
            multiple
            maxFiles={4}
            accept="image/png,image/jpeg"
            onChange={setPosEvidence}
            help={`Puedes subir evidencia nueva. La anterior se conserva. Máximo 4 fotos · ${MAX_EVIDENCE_MB} MB.`}
          />
        </section>
      ) : null}

      {hasSales || hasSalesEvidence ? (
        <section className="stack">
          <h3>Ventas del sistema</h3>
          <p className="help">El administrador solo corrige la venta del POS y el soporte de venta del sistema.</p>
          {hasSales ? (
            <CurrencyInput
              label="Venta del POS (COP)"
              value={sales}
              onChange={(event) => setSales(event.target.value)}
              help={`Anterior: ${formatCOP(Number(mine[0]?.previous_values.sales ?? cash.sales ?? 0))}`}
            />
          ) : null}
          {hasSalesEvidence ? (
            <>
              {cash.sales_evidence ? (
                <div>
                  <p className="help">Soporte actual. Si subes uno nuevo, reemplaza este archivo.</p>
                  <EvidenceGallery items={[{ id: cash.sales_evidence, label: 'Evidencia de venta del sistema', at: cash.reviewed_at ?? cash.created_at }]} />
                </div>
              ) : null}
              <EvidenceUploader
                label="Evidencia de venta del sistema"
                branch={cash.branch}
                capture
                dropzone
                accept="image/png,image/jpeg,application/pdf"
                onChange={setSalesEvidence}
              />
            </>
          ) : null}
        </section>
      ) : null}
      {hasNotes ? (
        <section className="stack">
          <label className="field">Notas<textarea value={notes} onChange={(event) => setNotes(event.target.value)} /></label>
          {existingNotesEvidence.length ? (
            <div>
              <p className="help">Soportes ya enviados. No se pueden eliminar.</p>
              <EvidenceGallery items={existingNotesEvidence.map((id, index) => ({
                id,
                label: existingNotesEvidence.length > 1 ? `Soporte de notas ${index + 1}` : 'Soporte de notas',
                at: cash.created_at,
              }))} />
            </div>
          ) : null}
          {remainingNotesEvidence > 0 ? (
            <EvidenceUploader
              label="Agregar soportes de notas"
              branch={cash.branch}
              dropzone
              capture
              multiple
              maxFiles={remainingNotesEvidence}
              onChange={setNotesEvidence}
              help={`Opcional. Hasta ${remainingNotesEvidence} soportes nuevos · ${MAX_EVIDENCE_MB} MB. Cámara, galería o PDF.`}
            />
          ) : null}
        </section>
      ) : null}
      {fields.includes('review_notes') ? <label className="field">Notas administrativas<textarea value={reviewNotes} onChange={(event) => setReviewNotes(event.target.value)} /></label> : null}

      <label className="field">
        Comentario de respuesta
        <textarea maxLength={1000} value={comment} onChange={(event) => setComment(event.target.value)} placeholder="Qué corregiste o por qué lo dejas igual" />
      </label>
      {error ? <div className="error">{error}</div> : null}
      <div className="actions">
        <button className="btn btn-primary" type="button" disabled={mutation.isPending} onClick={sendCorrection}>
          {mutation.isPending ? 'Enviando…' : 'Enviar corrección'}
        </button>
      </div>
      <p className="help">Sirve para efectivo, datáfono, transferencias, gastos, tirilla o venta del sistema. No hace falta crear un gasto nuevo.</p>
    </form>
    {hasExpenses ? (
      <Modal open={expenseOpen} title="Agregar gasto" onClose={() => setExpenseOpen(false)}>
        <ExpenseForm
          embedded
          locked
          cashId={cash.id}
          defaults={{ branch: cash.branch, date: cash.date, shift: expenseShift }}
          onSaved={() => {
            setExpenseOpen(false);
            void queryClient.invalidateQueries({ queryKey: queryKeys.expenses });
            void queryClient.invalidateQueries({ queryKey: queryKeys.cashDetail(cash.id) });
          }}
          onCancel={() => setExpenseOpen(false)}
        />
      </Modal>
    ) : null}
    <ConfirmDialog
      open={Boolean(expenseToDelete)}
      title="Eliminar gasto"
      message="Se quita este gasto del cuadre. Puedes enviar la corrección después."
      confirmLabel="Eliminar"
      danger
      busy={removeExpense.isPending}
      onClose={() => { if (!removeExpense.isPending) setExpenseToDelete(null); }}
      onConfirm={() => { if (expenseToDelete) removeExpense.mutate(expenseToDelete); }}
    />
    </>
  );
}
