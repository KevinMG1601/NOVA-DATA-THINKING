import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CASH_CONFIRMED } from '@/types';
import { queryKeys } from '@/app/queryClient';
import { cashClosingService } from '@/services/cashClosingService';
import { lowReportService } from '@/services/lowReportService';
import { userService } from '@/services/userService';
import { useAuth } from '@/context/AuthContext';
import { can, cashOnlyDashboard, lossOnlyDashboard } from '@/utils/roles';
import { formatCOP } from '@/utils/money';
import { collectedCents, confirmedDifferenceCents, sumNegativeDifferences } from '@/utils/difference';
import { cashiersByGaps } from '@/utils/cashierGaps';
import { nameOf } from '@/utils/names';
import { formatDateRange } from '@/utils/dates';
import { FilterBar, emptyFilters, matchesFilters, type ListFilters } from '@/components/FilterBar';
import { useBranchSyncedFilters } from '@/hooks/useBranchSyncedFilters';
import { currentMonthFilters } from '@/utils/periods';
import { DataTable } from '@/components/DataTable';
import { StatusBadge } from '@/components/StatusBadge';
import { BrandLoader } from '@/components/BrandLoader';
import { Metric } from '@/components/Metric';
import { inAdminQueue, inTreasuryQueue } from '@/utils/cashStatus';
import { PendingCorrectionsPanel } from '@/features/cuadres/corrections/PendingCorrectionsPanel';
import { seesPendingCorrections } from '@/features/cuadres/corrections/pendingCorrections';
import { salesPeriod, SedeSalesPanel } from '@/features/ventas/SedeSalesPanel';
import { sumEpicoRangeCents } from '@/features/ventas/epicoTotals';
import { epicoService } from '@/services/epicoService';

export function DashboardPage() {
  const { role, branches, profile } = useAuth();
  const monthDefaults: ListFilters = { ...emptyFilters, ...currentMonthFilters() };
  const [filters, setFilters] = useBranchSyncedFilters({ ...monthDefaults, branch: '' }, undefined, false);
  const dateFilters = useMemo<ListFilters>(
    () => ({ ...emptyFilters, from: filters.from, to: filters.to, week: filters.week }),
    [filters.from, filters.to, filters.week],
  );
  const range = { from: dateFilters.from, to: dateFilters.to };
  const showCash = !lossOnlyDashboard(role || 'cajero');
  const showLoss = !cashOnlyDashboard(role || 'cajero');
  const isManagement = can(role ?? undefined, 'gerencia');
  const epicoPeriod = salesPeriod(dateFilters.from, dateFilters.to);
  const cashQuery = useQuery({
    queryKey: [...queryKeys.cash, range.from, range.to],
    queryFn: () => cashClosingService.list(range),
    enabled: !lossOnlyDashboard(role || 'cajero'),
  });
  const correctionsQuery = useQuery({
    queryKey: queryKeys.pendingCorrections,
    queryFn: cashClosingService.listPendingCorrections,
    enabled: Boolean(profile) && seesPendingCorrections(role),
  });
  const lossQuery = useQuery({ queryKey: queryKeys.losses, queryFn: lowReportService.list, enabled: !cashOnlyDashboard(role || 'cajero') });
  const usersQuery = useQuery({ queryKey: queryKeys.users, queryFn: userService.list });
  const epicoRangeQuery = useQuery({
    queryKey: queryKeys.epicoRange(epicoPeriod.from, epicoPeriod.to),
    queryFn: () => epicoService.range(epicoPeriod.from, epicoPeriod.to),
    enabled: isManagement,
  });
  const cash = useMemo(() => (cashQuery.data || []).filter((row) => matchesFilters(row, dateFilters)), [cashQuery.data, dateFilters]);
  const losses = useMemo(() => (lossQuery.data || []).filter((row) => matchesFilters(row, dateFilters)), [lossQuery.data, dateFilters]);
  const users = usersQuery.data || [];
  const confirmed = cash.filter((row) => row.status === CASH_CONFIRMED);
  const confirmedDifference = sumNegativeDifferences(confirmed.map((row) => confirmedDifferenceCents(row)));
  const lossValue = losses.filter((row) => row.status !== 'Rechazada').reduce((sum, row) => sum + row.total_cents, 0);
  const companyLoss = losses.filter((row) => row.payroll_status === 'Asume empresa').reduce((sum, row) => sum + row.total_cents, 0);
  const waiting = (showCash && cashQuery.isLoading) || (showLoss && lossQuery.isLoading);
  const recaudoTotal = cash.reduce((sum, row) => sum + collectedCents(row), 0);
  const ventasTotal = cash.reduce((sum, row) => sum + (row.sales || 0), 0);
  const epicoTotal = sumEpicoRangeCents(epicoRangeQuery.data?.puntos ?? []);
  const periodLabel = formatDateRange(dateFilters.from, dateFilters.to);
  const scopeLabel = 'Todas las sedes';

  return (
    <div className="dashboard">
      <div className="heading">
        <div>
          <h1>{isManagement ? 'Resumen de gerencia' : 'Resumen de operación'}</h1>
          <p>{isManagement ? `Comparativo de ventas y recaudo por sede · ${periodLabel}` : 'Cada sede, cada jornada. Toda la operación a la vista.'}</p>
        </div>
      </div>
      <FilterBar
        value={dateFilters}
        onChange={(next) => setFilters({
          ...emptyFilters,
          from: next.from,
          to: next.to,
          week: next.week,
        })}
        showBranch={false}
        showCashFields={false}
        showState={false}
        defaults={monthDefaults}
      />
      {waiting ? <BrandLoader message="Cargando resumen…" /> : null}

      {!waiting && isManagement ? (
        <>
          <div className="metrics">
            <Metric
              tone="ok"
              label="Ventas Epico"
              value={epicoRangeQuery.isLoading ? '…' : epicoRangeQuery.isError ? '—' : formatCOP(epicoTotal)}
              hint={epicoRangeQuery.isError ? 'No se pudo leer Epico' : periodLabel}
            />
            <Metric tone="info" label="Ventas cuadres" value={formatCOP(ventasTotal)} hint={periodLabel} />
            <Metric tone="info" label="Recaudo cuadres" value={formatCOP(recaudoTotal)} hint={periodLabel} />
            <Metric
              tone={confirmedDifference < 0 ? 'danger' : 'neutral'}
              label="Faltantes confirmados"
              value={formatCOP(confirmedDifference)}
              hint={`${confirmed.length} cuadres · descuento real · ${scopeLabel}`}
            />
          </div>
          <SedeSalesPanel from={dateFilters.from} to={dateFilters.to} />
          <div className="dashboard-charts">
            <BranchChart title="Recaudo por sede" hint={periodLabel} rows={cash.map((row) => ({ branch: row.branch, total: collectedCents(row) }))} />
          <section className="panel gap-rank">
            <div className="panel-head">
              <div>
                <h2>Cajeros con más descuadres</h2>
                <p className="lead">{periodLabel}. Del que más veces no cuadró al que menos.</p>
              </div>
            </div>
            {cashiersByGaps(cash).length ? (
              <ol className="gap-list">
                {cashiersByGaps(cash).map((row, index) => (
                  <li key={row.cashier}>
                    <span className="gap-place">{String(index + 1).padStart(2, '0')}</span>
                    <span className="gap-person">
                      <strong>{nameOf(users, row.cashier)}</strong>
                      <small>{row.count} {row.count === 1 ? 'descuadre' : 'descuadres'}</small>
                    </span>
                    <strong className={row.faltante < 0 ? 'gap-short' : undefined}>{formatCOP(row.faltante)}</strong>
                  </li>
                ))}
              </ol>
            ) : <p className="help">Ningún cajero se descuadró en este período.</p>}
          </section>
          </div>
        </>
      ) : null}

      {!waiting && !isManagement && showCash ? (
        <div className="metrics">
          <Metric tone="info" label="Cuadres" value={cash.length} hint="Período seleccionado" />
          <Metric tone="warn" label="Por revisar" value={cash.filter((row) => inAdminQueue(row)).length} hint="Administrador" />
          <Metric tone="warn" label="Por confirmar" value={cash.filter((row) => inTreasuryQueue(row)).length} hint="Tesorería" />
          <Metric tone={confirmedDifference < 0 ? 'danger' : 'neutral'} label="Faltantes confirmados" value={formatCOP(confirmedDifference)} hint={`${confirmed.length} cerrados · descuento real`} />
        </div>
      ) : null}
      {!waiting && !isManagement && showLoss ? (
        <div className="metrics">
          <Metric tone="warn" label="Bajas" value={losses.length} hint="Período" />
          <Metric tone="warn" label="Por confirmar" value={losses.filter((row) => row.status === 'Pendiente').length} hint="Ingeniera" />
          <Metric tone="ok" label="Valor de bajas" value={formatCOP(lossValue)} hint="Sin rechazadas" />
          <Metric tone="ok" label="Asume empresa" value={formatCOP(companyLoss)} hint="Confirmadas" />
        </div>
      ) : null}
      {!waiting && !isManagement && showCash && showLoss ? (
        <div className="dashboard-charts">
          <BranchChart title="Recaudo por sede" hint={periodLabel} rows={cash.map((row) => ({ branch: row.branch, total: collectedCents(row) }))} />
          <BranchChart title="Bajas por sede" hint={periodLabel} rows={losses.filter((row) => row.status !== 'Rechazada').map((row) => ({ branch: row.branch, total: row.total_cents }))} />
        </div>
      ) : null}
      {!waiting && !isManagement && showCash ? (
        <div className={correctionsQuery.data?.length ? 'dashboard-split has-corrections' : 'dashboard-split'}>
          <section className="panel">
            <div className="panel-head"><h2>{role === 'cajero' ? 'Mis cuadres' : 'Cuadres'}</h2><Link className="btn btn-ghost" to="/app/cuadres">Ver cuadres →</Link></div>
            <DataTable
              rows={cash.slice(0, 8)}
              rowKey={(row) => row.id}
              empty="Aún no hay cuadres en este período."
              columns={[
                { key: 'date', header: 'Fecha', render: (row) => `${row.date} · ${row.shift}` },
                { key: 'branch', header: 'Sede', render: (row) => nameOf(branches, row.branch) },
                { key: 'declared', header: 'Recaudo', render: (row) => formatCOP(collectedCents(row)) },
                { key: 'status', header: 'Estado', render: (row) => <StatusBadge status={row.status} iconOnly /> },
              ]}
            />
          </section>
          <PendingCorrectionsPanel role={role} items={correctionsQuery.data || []} branchName={(id) => nameOf(branches, id)} />
        </div>
      ) : null}
      {!waiting && !isManagement && showLoss ? (
        <section className="panel">
          <div className="panel-head"><h2>Bajas</h2><Link className="btn btn-ghost" to="/app/bajas">Ver bajas →</Link></div>
          <DataTable
            rows={losses.slice(0, 8)}
            rowKey={(row) => row.id}
            empty="No hay bajas en este período."
            columns={[
              { key: 'date', header: 'Fecha' },
              { key: 'product', header: 'Producto', render: (row) => row.product_name },
              { key: 'total', header: 'Valor', render: (row) => formatCOP(row.total_cents) },
              { key: 'status', header: 'Estado', render: (row) => <StatusBadge status={row.status} /> },
            ]}
          />
        </section>
      ) : null}
    </div>
  );
}

function BranchChart({ title, hint, rows }: { title: string; hint?: string; rows: Array<{ branch: string; total: number }> }) {
  const { branches } = useAuth();
  const data = branches.map((branch) => ({
    ...branch,
    total: rows.filter((row) => row.branch === branch.id).reduce((sum, row) => sum + row.total, 0),
  }));
  const max = Math.max(1, ...data.map((item) => item.total));
  return (
    <section className="panel">
      <div className="panel-head">
        <div>
          <h2>{title}</h2>
          {hint ? <p className="chart-hint">{hint}</p> : null}
        </div>
      </div>
      {data.map((item) => (
        <div className="chart-row" key={item.id}>
          <span>{item.name}</span>
          <div className="bar-track"><div className="bar-fill" style={{ width: `${(item.total / max) * 100}%` }} /></div>
          <b>{formatCOP(item.total)}</b>
        </div>
      ))}
    </section>
  );
}
