import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CASH_ADMIN_CORRECTION, CASH_CONFIRMED, CASH_DRAFT, type CashClosing } from '@/types';
import { queryKeys } from '@/app/queryClient';
import { cashClosingService } from '@/services/cashClosingService';
import { userService } from '@/services/userService';
import { formatCOP } from '@/utils/money';
import { collectedCents, confirmedDifferenceCents, sumNegativeDifferences } from '@/utils/difference';
import { nameOf } from '@/utils/names';
import { can, CASH_ROLES } from '@/utils/roles';
import { hasPermission } from '@/utils/permissions';
import { inAdminQueue, inCashierCorrection, inTreasuryQueue } from '@/utils/cashStatus';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { DataTable } from '@/components/DataTable';
import { StatusBadge } from '@/components/StatusBadge';
import { DifferenceBox } from '@/components/DifferenceBox';
import { RoleGuard } from '@/components/RoleGuard';
import { Modal } from '@/components/Modal';
import { FilterBar, emptyFilters, matchesFilters, type ListFilters } from '@/components/FilterBar';
import { RowAction } from '@/components/RowAction';
import { useBranchSyncedFilters } from '@/hooks/useBranchSyncedFilters';
import { currentMonthFilters } from '@/utils/periods';
import { oneCashPerDay, orderedArqueos } from '@/utils/dayView';
import { ListSkeleton } from '@/components/ListSkeleton';
import { Metric } from '@/components/Metric';

function formatListDate(date: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!match) return date;
  return `${match[3]}-${match[2]}-${match[1]}`;
}

const SEDE_TONES = ['gold', 'ok', 'info', 'danger'] as const;

function sedeTone(branchId: string, branches: Array<{ id: string }>): (typeof SEDE_TONES)[number] {
  const index = branches.findIndex((branch) => branch.id === branchId);
  return SEDE_TONES[(index < 0 ? 0 : index) % SEDE_TONES.length] ?? 'gold';
}

export function CashListPage() {
  return (
    <RoleGuard roles={CASH_ROLES}>
      <CashList />
    </RoleGuard>
  );
}

function CashList() {
  const { role, branches } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const monthDefaults: ListFilters = { ...emptyFilters, ...currentMonthFilters() };
  const [filters, setFilters] = useBranchSyncedFilters(monthDefaults, 'carbones-cash-list-filters');
  const [importOpen, setImportOpen] = useState(false);
  const range = { from: filters.from, to: filters.to };
  const { data: rows = [], isError, error, refetch, isLoading } = useQuery({
    queryKey: [...queryKeys.cash, range.from, range.to],
    queryFn: () => cashClosingService.list(range),
  });
  const { data: users = [], isLoading: usersLoading } = useQuery({ queryKey: queryKeys.users, queryFn: userService.list });
  const cashiers = users.filter((user) => user.role === 'cajero');
  const visible = useMemo(() => oneCashPerDay(rows).filter((row) => matchesFilters(row, filters)), [rows, filters]);
  const confirmed = visible.filter((row) => row.status === CASH_CONFIRMED);
  const confirmedDifference = sumNegativeDifferences(confirmed.map((row) => confirmedDifferenceCents(row)));

  function actionLabel(row: CashClosing): string {
    if (row.status === CASH_DRAFT && role === 'superadmin') return 'Continuar borrador';
    if (row.status !== CASH_CONFIRMED && role === 'superadmin') return 'Editar valores';
    if (inCashierCorrection(row)) return 'Corregir cuadre';
    if (row.status === CASH_ADMIN_CORRECTION && can(role ?? undefined, 'administrador')) return 'Corregir ventas';
    if (inAdminQueue(row) && can(role ?? undefined, 'administrador')) {
      return row.sales != null ? 'Reenviar a tesorería' : 'Revisar ventas';
    }
    if (inTreasuryQueue(row) && can(role ?? undefined, 'tesoreria')) return 'Confirmar cuadre';
    return 'Ver detalle';
  }

  const deleteDraft = useMutation({
    mutationFn: (id: string) => cashClosingService.deleteDraft(id),
    onSuccess: async () => {
      push('Borrador eliminado.');
      await queryClient.invalidateQueries({ queryKey: queryKeys.cash });
      await queryClient.invalidateQueries({ queryKey: queryKeys.cashDrafts });
    },
    onError: (err) => push(err instanceof Error ? err.message : 'No se pudo eliminar el borrador.'),
  });

  function openRow(row: CashClosing) {
    if (role === 'superadmin' && row.status === CASH_DRAFT) {
      navigate(`/app/cuadres/nuevo?borrador=${row.id}`);
      return;
    }
    navigate(`/app/cuadres/${row.id}`);
  }

  const canCreate = hasPermission(role ?? undefined, 'create_reconciliation') || hasPermission(role ?? undefined, 'create_reconciliation_as_admin');

  return (
    <div>
      <div className="heading">
        <div>
          <h1>Cuadres de caja</h1>
          <p>Cajero reporta recaudo → Administrador registra ventas → Tesorería confirma o corrige la diferencia real.</p>
        </div>
        <div className="actions" style={{ marginTop: 0 }}>
          {can(role ?? undefined, 'administrador') ? <button type="button" className="btn btn-secondary" onClick={() => setImportOpen(true)}>Importar ventas CSV</button> : null}
          {canCreate ? <Link className="btn btn-primary" to="/app/cuadres/nuevo">+ Nuevo cuadre</Link> : null}
        </div>
      </div>
      <FilterBar value={filters} onChange={setFilters} showCashFields showState cashiers={cashiers} defaults={monthDefaults} />
      <div className="metrics">
        <Metric tone="info" label="Cuadres" value={visible.length} hint="En el período" onClick={() => setFilters({ ...filters, cashState: '', cashier: '' })} />
        <Metric tone="warn" label="Por revisar" value={visible.filter((row) => inAdminQueue(row)).length} hint="Administrador" />
        <Metric tone="warn" label="Por confirmar" value={visible.filter((row) => inTreasuryQueue(row)).length} hint="Tesorería" />
        <Metric tone={confirmedDifference < 0 ? 'danger' : 'neutral'} label="Faltantes confirmados" value={formatCOP(confirmedDifference)} hint={`${confirmed.length} cerrados · descuento real`} />
      </div>
      {isError ? <div className="error">{error instanceof Error ? error.message : 'No se pudieron cargar los cuadres.'} <button className="btn btn-ghost" type="button" onClick={() => void refetch()}>Reintentar</button></div> : null}
      <section className="panel cash-cards">
        {isLoading ? <ListSkeleton label="Cargando cuadres…" /> : (
          <DataTable
            rows={visible}
            rowKey={(row) => row.id}
            empty="Aún no hay cuadres en este período."
            columns={[
              { key: 'date', header: 'Fecha', render: (row) => (
                <span className="cash-date">{formatListDate(row.date)}</span>
              ) },
              { key: 'branch', header: 'Sede', render: (row) => (
                <span className={`sede-mark sede-mark--${sedeTone(row.branch, branches)}`}>{nameOf(branches, row.branch)}</span>
              ) },
              { key: 'cashier', header: 'Cajero', render: (row) => {
                const label = (id: string) => usersLoading ? '…' : nameOf(users, id);
                const segments = orderedArqueos(row.segments ?? []);
                const names = [...new Set(segments.length
                  ? segments.map((segment) => label(segment.cashier || row.cashier))
                  : [label(row.cashier)])];
                return (
                  <span className="cash-cashiers">
                    {names.map((name) => <span key={name}>{name}</span>)}
                  </span>
                );
              } },
              { key: 'declared', header: 'Recaudo', align: 'right', render: (row) => formatCOP(collectedCents(row)) },
              { key: 'sales', header: 'Ventas', align: 'right', render: (row) => formatCOP(row.sales) },
              { key: 'difference', header: 'Diferencia', align: 'right', render: (row) => <DifferenceBox cents={confirmedDifferenceCents(row)} /> },
              { key: 'status', header: 'Estado', render: (row) => <StatusBadge status={row.status} /> },
              { key: 'go', header: 'Acciones', className: 'cell-actions', render: (row) => (
                <div className="row-actions">
                  <RowAction label={actionLabel(row)} onClick={() => openRow(row)} />
                  {role === 'superadmin' && row.status === CASH_DRAFT ? (
                    <button type="button" className="btn btn-ghost" disabled={deleteDraft.isPending} onClick={() => deleteDraft.mutate(row.id)}>Eliminar</button>
                  ) : null}
                </div>
              ) },
            ]}
          />
        )}
      </section>
      <ImportSalesModal open={importOpen} onClose={() => setImportOpen(false)} onDone={(count) => {
        setImportOpen(false);
        push(`${count} cuadres revisados.`);
        void queryClient.invalidateQueries({ queryKey: queryKeys.cash });
      }} />
    </div>
  );
}

function ImportSalesModal({ open, onClose, onDone }: { open: boolean; onClose: () => void; onDone: (count: number) => void }) {
  const [error, setError] = useState('');
  useEffect(() => {
    if (!open) setError('');
  }, [open]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const file = new FormData(event.currentTarget).get('csv');
    if (!(file instanceof File) || !file.size) return;
    if (file.size > 500000) {
      setError('El CSV debe pesar máximo 500 KB.');
      return;
    }
    try {
      const result = await cashClosingService.importSales(await file.text());
      onDone(result.reviewed);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo importar.');
    }
  }
  return (
    <Modal open={open} title="Importar ventas del día" onClose={onClose}>
      <form onSubmit={(event) => void submit(event)}>
        <p className="help">Columnas: fecha,sede,cajero_uid,jornada,ventas,observacion. Si hay un error, no se guarda ninguna fila.</p>
        <label className="field">Archivo CSV<input name="csv" type="file" accept=".csv,text/csv" required /></label>
        {error ? <div className="error">{error}</div> : null}
        <div className="actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>Cerrar</button>
          <button className="btn btn-primary" type="submit">Importar y revisar</button>
        </div>
      </form>
    </Modal>
  );
}
