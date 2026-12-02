import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/app/queryClient';
import { Metric } from '@/components/Metric';
import { RoleGuard } from '@/components/RoleGuard';
import { BrandLoader } from '@/components/BrandLoader';
import { ErrorState } from '@/components/ErrorState';
import { epicoService, type EpicoDashboard, type EpicoDashboardPunto } from '@/services/epicoService';
import { formatBusinessDay, sameDayLastYear, todayBogota, weekdayName } from '@/utils/dates';
import { formatCOP } from '@/utils/money';

const VIEW_ROLES = ['gerencia', 'tesoreria', 'administrador', 'ingeniera', 'superadmin'] as const;
const TODAY_REFRESH_MS = 30 * 60 * 1000;

export function EpicoDashboardPage() {
  return (
    <RoleGuard roles={[...VIEW_ROLES]}>
      <EpicoDashboard />
    </RoleGuard>
  );
}

function EpicoDashboard() {
  const today = todayBogota();
  const lastYear = sameDayLastYear(today);
  const todayQuery = useQuery({
    queryKey: queryKeys.epicoDashboard(today),
    queryFn: () => epicoService.dashboard(today),
    refetchInterval: TODAY_REFRESH_MS,
    refetchOnWindowFocus: false,
  });
  const yearQuery = useQuery({
    queryKey: queryKeys.epicoDashboard(lastYear),
    queryFn: () => epicoService.dashboard(lastYear),
    staleTime: Infinity,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const refreshing = todayQuery.isFetching || yearQuery.isFetching;

  function update() {
    void todayQuery.refetch();
    void yearQuery.refetch();
  }

  return (
    <div className="stack">
      <div className="heading">
        <div>
          <h1>Venta comparativa</h1>
          <p>Hoy contra el mismo día del año pasado, por sede.</p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={update} disabled={refreshing}>
          {refreshing ? 'Actualizando…' : 'Actualizar'}
        </button>
      </div>

      {todayQuery.isLoading ? <BrandLoader message="Leyendo las ventas de hoy…" /> : null}
      {todayQuery.isError ? (
        <ErrorState
          message={todayQuery.error instanceof Error ? todayQuery.error.message : 'No se pudieron leer las ventas de hoy.'}
          actionLabel="Reintentar"
          onAction={() => void todayQuery.refetch()}
        />
      ) : null}

      {todayQuery.data ? (
        <Compare
          today={todayQuery.data}
          lastYearDate={lastYear}
          lastYear={yearQuery.data}
          lastYearLoading={yearQuery.isLoading}
          lastYearError={yearQuery.isError ? (yearQuery.error instanceof Error ? yearQuery.error.message : 'No se pudo leer el año pasado.') : null}
        />
      ) : null}
    </div>
  );
}

function centsOf(point: EpicoDashboardPunto | undefined): number | null {
  if (!point?.ok || !point.resumen) return null;
  return point.resumen.total_cents;
}

function sumOk(data: EpicoDashboard | undefined): number {
  return (data?.puntos ?? []).reduce((sum, point) => sum + (centsOf(point) ?? 0), 0);
}

function Compare({
  today,
  lastYearDate,
  lastYear,
  lastYearLoading,
  lastYearError,
}: {
  today: EpicoDashboard;
  lastYearDate: string;
  lastYear: EpicoDashboard | undefined;
  lastYearLoading: boolean;
  lastYearError: string | null;
}) {
  const byLast = new Map((lastYear?.puntos ?? []).map((point) => [point.branch, point]));
  const rows = [...today.puntos]
    .map((point) => ({ today: point, last: byLast.get(point.branch) }))
    .sort((left, right) => (centsOf(right.today) ?? -1) - (centsOf(left.today) ?? -1));
  const todayTotal = sumOk(today);
  const yearTotal = lastYear ? sumOk(lastYear) : null;
  const delta = yearTotal == null ? null : todayTotal - yearTotal;
  const todayWeekday = weekdayName(today.fecha);
  const lastWeekday = weekdayName(lastYearDate);
  const todayColumn = `Hoy · ${todayWeekday}`;
  const lastColumn = `Hace un año · ${lastWeekday}`;

  return (
    <>
      <div className="metrics">
        <Metric label="Hoy" value={formatCOP(todayTotal)} hint={formatBusinessDay(today.fecha)} tone="info" />
        <Metric
          label="Hace un año"
          value={lastYearLoading ? '…' : yearTotal == null ? '—' : formatCOP(yearTotal)}
          hint={formatBusinessDay(lastYearDate)}
        />
        <Metric
          label="Diferencia"
          value={delta == null ? '…' : formatCOP(delta)}
          tone={delta == null ? 'neutral' : delta >= 0 ? 'ok' : 'danger'}
          hint="Hoy menos el año pasado"
        />
      </div>

      {lastYearError ? <p className="field-error">{lastYearError}</p> : null}
      {rows.length === 0 ? (
        <ErrorState title="Sin sedes conectadas" message="Configura las credenciales en Integración Epico." />
      ) : (
        <section className="section-card year-compare">
          <div className="year-compare-head" aria-hidden="true">
            <span>Sede</span>
            <span>{todayColumn}</span>
            <span>{lastColumn}</span>
            <span>Diferencia</span>
          </div>
          {rows.map((row) => {
            const todayCents = centsOf(row.today);
            const lastCents = centsOf(row.last);
            const change = todayCents != null && lastCents != null ? todayCents - lastCents : null;
            return (
              <article className="year-compare-row" key={row.today.branch}>
                <strong className="year-compare-sede">{row.today.sede.replace(/^Sede\s+/i, '')}</strong>
                <span className="year-compare-amount" data-label={todayColumn}>{moneyOrGap(row.today)}</span>
                <span className="year-compare-amount" data-label={lastColumn}>{lastYearLoading && !row.last ? '…' : row.last ? moneyOrGap(row.last) : '—'}</span>
                <span
                  className={['year-compare-diff', change == null ? '' : change >= 0 ? 'year-up' : 'year-down'].filter(Boolean).join(' ')}
                  data-label="Diferencia"
                >
                  {change == null ? (lastYearLoading ? '…' : '—') : formatCOP(change)}
                </span>
              </article>
            );
          })}
        </section>
      )}
    </>
  );
}

function moneyOrGap(point: EpicoDashboardPunto): string {
  const cents = centsOf(point);
  return cents == null ? 'Sin conexión' : formatCOP(cents);
}
