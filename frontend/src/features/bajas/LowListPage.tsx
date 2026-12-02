import { useMemo } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/app/queryClient';
import { lowReportService } from '@/services/lowReportService';
import { catalogService } from '@/services/userService';
import { notificationService } from '@/services/notificationService';
import { formatCOP } from '@/utils/money';
import { nameOf } from '@/utils/names';
import { can, LOSS_ROLES } from '@/utils/roles';
import { useAuth } from '@/context/AuthContext';
import { DataTable } from '@/components/DataTable';
import { StatusBadge } from '@/components/StatusBadge';
import { RoleGuard } from '@/components/RoleGuard';
import { FilterBar, emptyFilters, matchesFilters, type ListFilters } from '@/components/FilterBar';
import { RowAction } from '@/components/RowAction';
import { useBranchSyncedFilters } from '@/hooks/useBranchSyncedFilters';
import { currentMonthFilters } from '@/utils/periods';
import { ListSkeleton } from '@/components/ListSkeleton';
import { Metric } from '@/components/Metric';
import type { LowReport } from '@/types';

export function LowListPage() {
  return (
    <RoleGuard roles={LOSS_ROLES}>
      <LowList />
    </RoleGuard>
  );
}

function LowList() {
  const { role, branches } = useAuth();
  const navigate = useNavigate();
  const monthDefaults: ListFilters = { ...emptyFilters, ...currentMonthFilters() };
  const [filters, setFilters] = useBranchSyncedFilters(monthDefaults);
  const { data: rows = [], isLoading } = useQuery({ queryKey: queryKeys.losses, queryFn: lowReportService.list });
  const { data: employees = [] } = useQuery({ queryKey: queryKeys.employees, queryFn: catalogService.employees });
  const visible = useMemo(() => rows.filter((row) => matchesFilters(row, filters)), [rows, filters]);

  function actionLabel(row: LowReport): string {
    if (row.status === 'Pendiente' && can(role ?? undefined, 'ingeniera')) return 'Confirmar baja';
    if (row.payroll_status === 'Pendiente de autorización' && can(role ?? undefined, 'ingeniera')) return 'Autorizar descuento';
    return 'Ver detalle';
  }

  async function exportPayroll() {
    const params = new URLSearchParams();
    if (filters.branch) params.set('branch', filters.branch);
    if (filters.from) params.set('from', filters.from);
    if (filters.to) params.set('to', filters.to);
    await notificationService.downloadPayroll(params.toString());
  }

  return (
    <div>
      <div className="heading">
        <div>
          <h1>Bajas</h1>
          <p>Registra incidentes, revisa responsables y separa la autorización de nómina.</p>
        </div>
        <div className="actions" style={{ marginTop: 0 }}>
          {can(role ?? undefined, 'ingeniera') ? <button type="button" className="btn btn-secondary" onClick={() => void exportPayroll()}>Exportar nómina</button> : null}
          {can(role ?? undefined, 'administrador', 'jefe') ? <Link className="btn btn-primary" to="/app/bajas/nueva">+ Reportar baja</Link> : null}
        </div>
      </div>
      <FilterBar value={filters} onChange={setFilters} defaults={monthDefaults} />
      <div className="metrics">
        <Metric tone="warn" label="Bajas reportadas" value={visible.length} hint="Período" />
        <Metric tone="warn" label="Pendientes" value={visible.filter((row) => row.status === 'Pendiente').length} hint="Revisión" />
        <Metric tone="ok" label="Asume la empresa" value={formatCOP(visible.filter((row) => row.payroll_status === 'Asume empresa').reduce((sum, row) => sum + row.total_cents, 0))} hint="Aprobadas" />
        <Metric tone="ok" label="Autorizadas" value={formatCOP(visible.filter((row) => row.payroll_status === 'Autorizada para exportar').reduce((sum, row) => sum + row.total_cents, 0))} hint="Con soporte" />
      </div>
      <section className="panel">
        {isLoading ? <ListSkeleton label="Cargando bajas…" /> : (
          <DataTable
            rows={visible}
            rowKey={(row) => row.id}
            empty="No se encontraron bajas."
            columns={[
              { key: 'date', header: 'Fecha' },
              { key: 'product', header: 'Producto / sede', render: (row) => <>{row.product_name}<br /><small>{nameOf(branches, row.branch)}</small></> },
              { key: 'qty', header: 'Cantidad', render: (row) => `${row.quantity} ${row.unit}` },
              { key: 'resp', header: 'Responsables', render: (row) => row.responsibles.map((id) => nameOf(employees, id)).join(', ') },
              { key: 'total', header: 'Valor', render: (row) => formatCOP(row.total_cents) },
              { key: 'status', header: 'Revisión', render: (row) => <StatusBadge status={row.status} /> },
              { key: 'payroll', header: 'Nómina', render: (row) => <StatusBadge status={row.payroll_status} /> },
              { key: 'go', header: 'Acciones', className: 'cell-actions', render: (row) => <RowAction label={actionLabel(row)} onClick={() => navigate(`/app/bajas/${row.id}`)} /> },
            ]}
          />
        )}
        <p className="help">Aprobar una baja no aplica un descuento. La exportación incluye únicamente registros autorizados.</p>
      </section>
    </div>
  );
}
