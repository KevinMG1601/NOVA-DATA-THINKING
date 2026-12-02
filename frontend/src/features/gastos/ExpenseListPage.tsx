import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/app/queryClient';
import { expenseMutationKeys, invalidateKeys } from '@/app/queryInvalidation';
import { expenseService } from '@/services/expenseService';
import { formatCOP } from '@/utils/money';
import { CurrencyInput } from '@/components/CurrencyInput';
import { nameOf } from '@/utils/names';
import { can, EXPENSE_ROLES } from '@/utils/roles';
import { hasPermission } from '@/utils/permissions';
import { todayBogota } from '@/utils/dates';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { DataTable } from '@/components/DataTable';
import { RoleGuard } from '@/components/RoleGuard';
import { FilterBar, matchesFilters } from '@/components/FilterBar';
import { RowAction } from '@/components/RowAction';
import { EvidenceGallery } from '@/components/EvidenceGallery';
import { EvidenceUploader } from '@/components/EvidenceUploader';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ListSkeleton } from '@/components/ListSkeleton';
import { Modal } from '@/components/Modal';
import { useBranchSyncedFilters } from '@/hooks/useBranchSyncedFilters';
import type { Expense } from '@/types';

export function ExpenseListPage() {
  return (
    <RoleGuard roles={EXPENSE_ROLES}>
      <ExpenseList />
    </RoleGuard>
  );
}

function ExpenseList() {
  const { role, branches } = useAuth();
  const { push } = useToast();
  const queryClient = useQueryClient();
  const today = todayBogota();
  const [filters, setFilters] = useBranchSyncedFilters({ from: today, to: today });
  const [unlinkedOnly, setUnlinkedOnly] = useState(false);
  const [selected, setSelected] = useState<Expense | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [editing, setEditing] = useState(false);
  const [amount, setAmount] = useState('');
  const [reason, setReason] = useState('');
  const [merchant, setMerchant] = useState('');
  const canDelete = hasPermission(role ?? undefined, 'delete_expense');
  const canDeleteUnlinked = hasPermission(role ?? undefined, 'delete_unlinked_expense');
  const canReplace = hasPermission(role ?? undefined, 'replace_expense_evidence');
  const removeExpense = useMutation({
    mutationFn: (id: string) => expenseService.remove(id),
    onSuccess: async () => {
      await invalidateKeys(queryClient, expenseMutationKeys());
      push('Gasto eliminado.');
      setConfirmDelete(false);
      setSelected(null);
    },
  });
  const saveExpense = useMutation({
    mutationFn: () => {
      if (!selected) throw new Error('Selecciona un gasto.');
      return expenseService.update(selected.id, { amount, reason, merchant });
    },
    onSuccess: async (saved) => {
      await invalidateKeys(queryClient, expenseMutationKeys());
      setSelected(saved);
      setEditing(false);
      push('Gasto actualizado.');
    },
    onError: (err: Error) => push(err.message),
  });
  const replacePhoto = useMutation({
    mutationFn: ({ id, evidence }: { id: string; evidence: string }) => expenseService.replaceEvidence(id, evidence),
    onSuccess: async (saved) => {
      await invalidateKeys(queryClient, expenseMutationKeys());
      setSelected(saved);
      push('Foto del gasto actualizada.');
    },
  });
  const { data: rows = [], isLoading } = useQuery({ queryKey: queryKeys.expenses, queryFn: expenseService.list });
  const visible = useMemo(
    () => rows.filter((row) => matchesFilters(row, filters) && (!unlinkedOnly || !row.cash_id)),
    [rows, filters, unlinkedOnly],
  );
  const total = visible.reduce((sum, row) => sum + row.amount_cents, 0);

  return (
    <div>
      <div className="heading">
        <div>
          <h1>Gastos de caja</h1>
          <p>Regístralos antes de enviar el cuadre. Quedan bloqueados al vincularse.</p>
        </div>
        {can(role ?? undefined, 'cajero') ? <Link className="btn btn-primary" to="/app/gastos/nuevo">+ Registrar gasto</Link> : null}
      </div>
      <FilterBar
        value={filters}
        onChange={setFilters}
        showCashFields
        extra={(
          <button
            type="button"
            className={`btn btn-secondary${unlinkedOnly ? ' active' : ''}`}
            onClick={() => setUnlinkedOnly((open) => !open)}
          >
            Solo sin cuadre
          </button>
        )}
      />
      <section className="panel">
        <div className="panel-head"><h2>Total · {formatCOP(total)}</h2></div>
        {isLoading ? <ListSkeleton label="Cargando gastos…" /> : (
          <DataTable
            rows={visible}
            rowKey={(row) => row.id}
            empty="Registra los gastos antes de enviar el cuadre."
            columns={[
              { key: 'date', header: 'Fecha / jornada', render: (row) => `${row.date} · ${row.shift}` },
              { key: 'branch', header: 'Sede', render: (row) => nameOf(branches, row.branch) },
              { key: 'reason', header: 'Motivo' },
              { key: 'merchant', header: 'Lugar de compra' },
              { key: 'amount', header: 'Valor', render: (row) => formatCOP(row.amount_cents) },
              {
                key: 'cash',
                header: 'Cuadre',
                render: (row) => (
                  <span className={`pill ${row.cash_id ? 'ok' : 'pending'}`}>
                    {row.cash_id ? 'Adjunto al cuadre' : 'Sin cuadre asociado'}
                  </span>
                ),
              },
              { key: 'go', header: 'Acciones', className: 'cell-actions', render: (row) => <RowAction label="Ver gasto" onClick={() => setSelected(row)} /> },
            ]}
          />
        )}
      </section>
      <Modal open={Boolean(selected)} title="Detalle del gasto" onClose={() => setSelected(null)}>
        {selected ? (
          <div className="stack">
            <span className={`pill ${selected.cash_id ? 'ok' : 'pending'}`}>
              {selected.cash_id ? 'Adjunto al cuadre' : 'Sin cuadre asociado'}
            </span>
            <div className="note">
              {selected.reason}<br />
              {formatCOP(selected.amount_cents)} · {selected.merchant}<br />
              {selected.date} · {selected.shift} · {nameOf(branches, selected.branch)}
            </div>
            <EvidenceGallery items={[{ id: selected.evidence, label: 'Foto del gasto', at: selected.created_at }]} />
            {canReplace ? (
              <EvidenceUploader
                label="Cambiar foto del gasto"
                dropzone
                branch={selected.branch}
                onChange={(ids) => {
                  const next = ids[ids.length - 1];
                  if (next && next !== selected.evidence) replacePhoto.mutate({ id: selected.id, evidence: next });
                }}
              />
            ) : null}
            <p className="help">{selected.locked ? 'Este gasto ya está en un cuadre confirmado.' : 'Puedes editarlo o eliminarlo mientras el cuadre no esté confirmado.'}</p>
            {!selected.locked && (canDelete || canDeleteUnlinked) && editing ? (
              <div className="stack">
                <CurrencyInput label="Valor (COP)" value={amount} onChange={(event) => setAmount(event.target.value)} />
                <label className="field">Motivo<input value={reason} onChange={(event) => setReason(event.target.value)} /></label>
                <label className="field">Lugar de compra<input value={merchant} onChange={(event) => setMerchant(event.target.value)} /></label>
                <div className="actions">
                  <button type="button" className="btn btn-secondary" onClick={() => setEditing(false)}>Cancelar</button>
                  <button type="button" className="btn btn-primary" disabled={saveExpense.isPending} onClick={() => saveExpense.mutate()}>Guardar gasto</button>
                </div>
              </div>
            ) : (
              <div className="actions">
                {!selected.locked && (canDelete || canDeleteUnlinked) ? (
                  <button type="button" className="btn btn-secondary" onClick={() => { setAmount(String(Math.round(selected.amount_cents / 100))); setReason(selected.reason); setMerchant(selected.merchant); setEditing(true); }}>Editar gasto</button>
                ) : null}
                {(canDelete || (canDeleteUnlinked && !selected.locked)) ? (
                  <button type="button" className="transfer-remove" aria-label="Eliminar gasto" onClick={() => setConfirmDelete(true)}>
                    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
                      <path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13M10 11v6M14 11v6" />
                    </svg>
                  </button>
                ) : null}
              </div>
            )}
          </div>
        ) : null}
      </Modal>
      <ConfirmDialog
        open={confirmDelete && Boolean(selected)}
        title="Eliminar gasto"
        message={selected?.cash_id ? 'Se borra el gasto. Si ya estaba en un cuadre, el total de gastos y lo declarado se recalculan.' : 'Se borra este gasto. Todavía no está en un cuadre.'}
        confirmLabel="Eliminar"
        danger
        busy={removeExpense.isPending}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => { if (selected) removeExpense.mutate(selected.id); }}
      />
    </div>
  );
}
