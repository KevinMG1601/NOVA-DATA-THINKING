import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/app/queryClient';
import { epicoService, type EpicoDashboardPunto, type EpicoRangoPunto } from '@/services/epicoService';
import { formatCOP } from '@/utils/money';
import { formatDateRange, monthRange, todayBogota } from '@/utils/dates';
import { rankSedes } from '@/features/ventas/sedeRanking';

/** Si el filtro trae fechas, las usa; si no, el mes calendario actual. */
export function salesPeriod(from?: string, to?: string, today = todayBogota()): { from: string; to: string } {
  const month = monthRange(today);
  return {
    from: from || month.from,
    to: to || month.to,
  };
}

const SEDE_COLORS = ['var(--gold)', 'var(--ok)', 'var(--info)', 'var(--danger)'];

function toRank(point: EpicoDashboardPunto) {
  return {
    branch: point.branch,
    sede: point.sede.replace(/^Sede\s+/i, ''),
    ok: point.ok && point.resumen != null,
    totalCents: point.resumen?.total_cents ?? 0,
    count: point.resumen?.count ?? 0,
    ultimaCents: point.ultima?.total_cents ?? null,
    ultimaAt: point.ultima?.at || null,
    ...(point.error ? { error: point.error } : {}),
  };
}

function clockNow(): string {
  return new Date().toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false, timeZone: 'America/Bogota' });
}

export function SedeSalesPanel({ from, to }: { from?: string; to?: string } = {}) {
  const today = todayBogota();
  const period = salesPeriod(from, to, today);
  const periodLabel = formatDateRange(period.from, period.to);

  const live = useQuery({
    queryKey: queryKeys.epicoDashboard(today),
    queryFn: () => epicoService.dashboard(today),
    refetchInterval: 60_000,
  });
  const ranked = live.data ? rankSedes(live.data.puntos.map(toRank)) : [];

  const periodSales = useQuery({
    queryKey: queryKeys.epicoRange(period.from, period.to),
    queryFn: () => epicoService.range(period.from, period.to),
  });

  const connected = ranked.filter((row) => row.ok).length;
  const dayTotal = ranked.reduce((sum, row) => row.ok ? sum + row.totalCents : sum, 0);
  const topCents = ranked.reduce((max, row) => row.ok ? Math.max(max, row.totalCents) : max, 0);

  return (
    <>
      <section className="panel sede-rank">
        <div className="sede-day-head">
          <div>
            <span>Ventas de hoy</span>
            <strong className="sede-day-total">{formatCOP(dayTotal)}</strong>
          </div>
          <div className="sede-day-side">
            <span>Hoy</span>
            <strong>{connected} {connected === 1 ? 'sede' : 'sedes'}</strong>
            {live.data ? <small>Actualizado a las {clockNow()}</small> : null}
          </div>
        </div>
        {live.isLoading ? <p className="help">Leyendo ventas de Epico…</p> : null}
        {live.isError ? <p className="field-error">{live.error instanceof Error ? live.error.message : 'No se pudieron leer las ventas.'}</p> : null}
        {ranked.length ? (
          <div className="sede-rank-body">
            <ol className="sede-columns">
              {ranked.map((row, index) => {
                const height = row.ok && topCents > 0 ? Math.max(18, Math.round((row.totalCents / topCents) * 140)) : 8;
                const color = SEDE_COLORS[index % SEDE_COLORS.length] ?? 'var(--gold)';
                return (
                  <li key={row.branch}>
                    <span>{row.sede}</span>
                    <span className="sede-column" style={{ height: `${height}px`, background: row.ok ? color : 'var(--line)' }} />
                  </li>
                );
              })}
            </ol>
            <ul className="sede-rank-values">
              {ranked.map((row, index) => (
                <li key={row.branch}>
                  <span className="sede-swatch" style={{ background: row.ok ? SEDE_COLORS[index % SEDE_COLORS.length] : 'var(--line)' }} />
                  <span>{row.sede}</span>
                  <strong>{row.ok ? formatCOP(row.totalCents) : 'Sin conexión'}</strong>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </section>

      <div className="sede-pair">
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Venta por sede</h2>
            <p className="lead">{periodLabel}</p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => void periodSales.refetch()} disabled={periodSales.isFetching}>
            {periodSales.isFetching ? 'Actualizando…' : 'Actualizar'}
          </button>
        </div>
        {periodSales.isLoading ? <p className="help">Leyendo el período…</p> : null}
        {periodSales.isError ? <p className="field-error">{periodSales.error instanceof Error ? periodSales.error.message : 'No se pudo leer el período.'}</p> : null}
        {periodSales.data ? <SedePie puntos={periodSales.data.puntos} /> : null}
      </section>

      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Venta por categoría</h2>
            <p className="lead">Efectivo, transferencia y datáfono · {periodLabel}</p>
          </div>
          <button type="button" className="btn btn-secondary" onClick={() => void periodSales.refetch()} disabled={periodSales.isFetching}>
            {periodSales.isFetching ? 'Actualizando…' : 'Actualizar'}
          </button>
        </div>
        {periodSales.isLoading ? <p className="help">Leyendo el período…</p> : null}
        {periodSales.isError ? <p className="field-error">{periodSales.error instanceof Error ? periodSales.error.message : 'No se pudo leer el período.'}</p> : null}
        {periodSales.data ? <CategoryBars puntos={periodSales.data.puntos} /> : null}
      </section>
      </div>
    </>
  );
}

function sedeTotal(punto: EpicoRangoPunto): number {
  return punto.dias.reduce((sum, day) => sum + (day.total_cents ?? 0), 0);
}

function sedeName(name: string): string {
  return name.replace(/^Sede\s+/i, '');
}

/** Sector de la torta. El ángulo 0 queda arriba y crece en el sentido del reloj. */
function slicePath(start: number, end: number): string {
  const sweep = end - start;
  if (sweep >= 0.999) return 'M 100 22 A 78 78 0 1 1 99.9 22 Z';
  const radius = 78;
  const cx = 100;
  const cy = 100;
  const a0 = start * Math.PI * 2 - Math.PI / 2;
  const a1 = end * Math.PI * 2 - Math.PI / 2;
  const x0 = cx + Math.cos(a0) * radius;
  const y0 = cy + Math.sin(a0) * radius;
  const x1 = cx + Math.cos(a1) * radius;
  const y1 = cy + Math.sin(a1) * radius;
  const large = sweep > 0.5 ? 1 : 0;
  return `M ${cx} ${cy} L ${x0} ${y0} A ${radius} ${radius} 0 ${large} 1 ${x1} ${y1} Z`;
}

function sliceNudge(start: number, end: number): { x: number; y: number } {
  const mid = ((start + end) / 2) * Math.PI * 2 - Math.PI / 2;
  return { x: Math.cos(mid) * 8, y: Math.sin(mid) * 8 };
}

function SedePie({ puntos }: { puntos: EpicoRangoPunto[] }) {
  const slices = puntos
    .map((punto, index) => ({ punto, total: sedeTotal(punto), color: SEDE_COLORS[index % SEDE_COLORS.length] ?? 'var(--gold)' }))
    .filter((slice) => slice.total > 0)
    .sort((left, right) => right.total - left.total);
  const sum = slices.reduce((total, slice) => total + slice.total, 0);
  const [hover, setHover] = useState<string | null>(null);
  const [pinned, setPinned] = useState<string | null>(null);
  const shown = pinned ?? hover;
  let cursor = 0;
  const arcs = slices.map((slice) => {
    const start = cursor;
    cursor += sum === 0 ? 0 : slice.total / sum;
    return { ...slice, start, end: cursor, name: sedeName(slice.punto.sede) };
  });
  const active = arcs.find((slice) => slice.punto.branch === shown) ?? null;

  function pin(branch: string) {
    setPinned((current) => current === branch ? null : branch);
  }

  return (
    <div className="sede-pie-row">
      <ul className="sede-legend">
        {arcs.length ? arcs.map((slice) => (
          <li
            key={slice.punto.branch}
            className={shown === slice.punto.branch ? 'is-on' : undefined}
            onPointerEnter={() => setHover(slice.punto.branch)}
            onPointerLeave={() => setHover(null)}
          >
            <button type="button" onClick={() => pin(slice.punto.branch)}>
              <span className="sede-swatch" style={{ background: slice.color }} />
              <span>{slice.name}</span>
              <strong>{formatCOP(slice.total)}</strong>
            </button>
          </li>
        )) : <li>Sin ventas en este mes.</li>}
      </ul>
      <div className="sede-pie-stage">
        <p className={`sede-pie-tip${active ? ' is-on' : ''}`} aria-live="polite">
          {active ? (
            <>
              <span>{active.name}</span>
              <strong>{formatCOP(active.total)}</strong>
              <small>{Math.round((active.total / sum) * 100)}%</small>
            </>
          ) : null}
        </p>
        <svg className="sede-pie" viewBox="0 0 200 200" role="img" aria-label="Venta por sede del mes">
          {arcs.length ? arcs.map((slice) => {
            const nudge = sliceNudge(slice.start, slice.end);
            const on = shown === slice.punto.branch;
            return (
              <path
                key={slice.punto.branch}
                className={`sede-pie-slice${on ? ' is-on' : ''}`}
                d={slicePath(slice.start, slice.end)}
                fill={slice.color}
                style={{ transform: on ? `translate(${nudge.x}px, ${nudge.y}px)` : 'translate(0px, 0px)' }}
                role="button"
                tabIndex={0}
                aria-label={`${slice.name}, ${formatCOP(slice.total)}`}
                aria-pressed={pinned === slice.punto.branch}
                onPointerEnter={() => setHover(slice.punto.branch)}
                onPointerLeave={() => setHover(null)}
                onClick={() => pin(slice.punto.branch)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    pin(slice.punto.branch);
                  }
                }}
              />
            );
          }) : <circle cx="100" cy="100" r="78" fill="var(--line)" />}
        </svg>
      </div>
    </div>
  );
}

function CategoryBars({ puntos }: { puntos: EpicoRangoPunto[] }) {
  const totals = puntos.reduce((sum, punto) => {
    for (const day of punto.dias) {
      sum.efectivo += day.efectivo_cents ?? 0;
      sum.transferencia += day.transferencia_cents ?? 0;
      sum.datafono += day.datafono_cents ?? 0;
    }
    return sum;
  }, { efectivo: 0, transferencia: 0, datafono: 0 });
  const rows = [
    { key: 'efectivo', label: 'Efectivo', cents: totals.efectivo, color: 'var(--ok)' },
    { key: 'transferencia', label: 'Transferencia', cents: totals.transferencia, color: '#3d6b9a' },
    { key: 'datafono', label: 'Datáfono', cents: totals.datafono, color: '#c47a2b' },
  ];
  const max = Math.max(1, ...rows.map((row) => row.cents));
  return (
    <div className="sede-chart">
      <div className="sede-cats">
        {rows.map((row) => (
          <div key={row.key}>
            <div className="sede-bar-label">
              <span>{row.label}</span>
              <strong>{formatCOP(row.cents)}</strong>
            </div>
            <span className="sede-bar-track" aria-hidden="true">
              <span style={{ width: `${Math.round((row.cents / max) * 100)}%`, background: row.color }} />
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
