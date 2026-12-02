import { useMemo, useState, type PointerEvent } from 'react';
import type { Branch, CashClosing } from '@/types';
import { formatCOP } from '@/utils/money';
import {
  eachDay,
  formatDateRange,
  isoWeekFromDate,
  monthRange,
  rangeFromIsoWeek,
  shiftIsoWeek,
} from '@/utils/dates';
import { dailyTotals, smoothPath } from '@/utils/history';

type Span = 'week' | 'lastWeek' | 'month';
type Series = 'sales' | 'declared';

const WIDTH = 640;
const HEIGHT = 240;
const PAD = { top: 24, right: 18, bottom: 36, left: 52 };

export function SalesHistoryChart({ rows, branches }: { rows: CashClosing[]; branches: Branch[] }) {
  const [branch, setBranch] = useState('');
  const [span, setSpan] = useState<Span>('week');
  const [series, setSeries] = useState<Series>('sales');
  const [active, setActive] = useState<number | null>(null);

  const range = useMemo(() => {
    const week = isoWeekFromDate();
    if (span === 'lastWeek') return rangeFromIsoWeek(shiftIsoWeek(week, -1));
    if (span === 'month') return monthRange();
    return rangeFromIsoWeek(week);
  }, [span]);

  const days = useMemo(() => eachDay(range.from, range.to), [range]);
  const values = useMemo(() => dailyTotals(rows, days, branch, series), [rows, days, branch, series]);
  const total = values.reduce((sum, value) => sum + value, 0);
  const max = Math.max(1, ...values);
  const plotWidth = WIDTH - PAD.left - PAD.right;
  const plotHeight = HEIGHT - PAD.top - PAD.bottom;
  const points = values.map((value, index) => ({
    x: PAD.left + (days.length === 1 ? plotWidth / 2 : (index / Math.max(1, days.length - 1)) * plotWidth),
    y: PAD.top + plotHeight - (value / max) * plotHeight,
  }));
  const firstPoint = points[0];
  const lastPoint = points[points.length - 1];
  const line = smoothPath(points);
  const area = firstPoint && lastPoint
    ? `${line} L ${lastPoint.x} ${PAD.top + plotHeight} L ${firstPoint.x} ${PAD.top + plotHeight} Z`
    : '';
  const selected = active ?? lastWithValue(values);
  const selectedDay = selected == null ? null : days[selected] ?? null;
  const selectedValue = selected == null ? 0 : values[selected] ?? 0;
  const selectedPoint = selected == null ? null : points[selected] ?? null;
  const branchName = branches.find((item) => item.id === branch)?.name || 'Todas las sedes';
  const ticks = [0, 0.5, 1].map((ratio) => ({
    y: PAD.top + plotHeight - ratio * plotHeight,
    label: formatAxis(max * ratio),
  }));

  function onPointer(event: PointerEvent<SVGSVGElement>) {
    const rect = event.currentTarget.getBoundingClientRect();
    const x = ((event.clientX - rect.left) / rect.width) * WIDTH;
    const nearest = points.reduce((best, point, index) => {
      const current = points[best];
      if (!current) return index;
      return Math.abs(point.x - x) < Math.abs(current.x - x) ? index : best;
    }, 0);
    setActive(nearest);
  }

  return (
    <section className="panel history-panel">
      <div className="panel-head history-head">
        <div>
          <h2>Histórico de {series === 'sales' ? 'ventas' : 'recaudo'}</h2>
          <p className="chart-hint">{branchName} · {formatDateRange(range.from, range.to)}</p>
        </div>
        <div className="history-tools">
          <label className="field history-branch">
            Sede
            <select value={branch} onChange={(event) => setBranch(event.target.value)}>
              <option value="">Todas las sedes</option>
              {branches.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
          <div className="period-chips compact">
            <button type="button" className={`btn btn-secondary${series === 'sales' ? ' active' : ''}`} onClick={() => setSeries('sales')}>Ventas</button>
            <button type="button" className={`btn btn-secondary${series === 'declared' ? ' active' : ''}`} onClick={() => setSeries('declared')}>Recaudo</button>
          </div>
          <div className="period-chips compact">
            <button type="button" className={`btn btn-secondary${span === 'week' ? ' active' : ''}`} onClick={() => setSpan('week')}>Semana</button>
            <button type="button" className={`btn btn-secondary${span === 'lastWeek' ? ' active' : ''}`} onClick={() => setSpan('lastWeek')}>Semana pasada</button>
            <button type="button" className={`btn btn-secondary${span === 'month' ? ' active' : ''}`} onClick={() => setSpan('month')}>Mes</button>
          </div>
        </div>
      </div>

      <div className="history-total">
        <strong>{formatCOP(selectedValue)}</strong>
        <small>{selectedDay ? labelDay(selectedDay, true) : 'Sin movimiento'}</small>
      </div>

      {days.length && total === 0 ? (
        <p className="empty">Aún no hay {series === 'sales' ? 'ventas' : 'recaudo'} en este período.</p>
      ) : (
        <svg
          className="history-svg"
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          role="img"
          aria-label={`Histórico de ${series === 'sales' ? 'ventas' : 'recaudo'} de ${branchName}`}
          onPointerMove={onPointer}
          onPointerLeave={() => setActive(null)}
        >
          <defs>
            <linearGradient id="history-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--gold)" stopOpacity="0.28" />
              <stop offset="100%" stopColor="var(--gold)" stopOpacity="0" />
            </linearGradient>
          </defs>
          {ticks.map((tick) => (
            <g key={tick.y}>
              <line x1={PAD.left} x2={WIDTH - PAD.right} y1={tick.y} y2={tick.y} className="history-grid" />
              <text x={PAD.left - 8} y={tick.y + 4} textAnchor="end" className="history-axis">{tick.label}</text>
            </g>
          ))}
          {days.map((day, index) => (
            shouldLabel(index, days.length, span) ? (
              <text key={day} x={points[index]?.x ?? 0} y={HEIGHT - 10} textAnchor="middle" className="history-axis">
                {labelDay(day, span === 'month')}
              </text>
            ) : null
          ))}
          <path d={area} fill="url(#history-fill)" />
          <path d={line} className="history-line" />
          {selectedPoint ? (
            <>
              <line x1={selectedPoint.x} x2={selectedPoint.x} y1={PAD.top} y2={PAD.top + plotHeight} className="history-cursor" />
              <circle cx={selectedPoint.x} cy={selectedPoint.y} r="6" className="history-dot" />
            </>
          ) : null}
        </svg>
      )}
    </section>
  );
}

function lastWithValue(values: number[]): number | null {
  for (let index = values.length - 1; index >= 0; index -= 1) {
    if (values[index] ?? 0) return index;
  }
  return values.length ? values.length - 1 : null;
}

function shouldLabel(index: number, count: number, span: Span): boolean {
  if (span !== 'month') return true;
  return index === 0 || index === count - 1 || index % 5 === 0;
}

function labelDay(date: string, numeric: boolean): string {
  const value = new Date(`${date}T12:00:00`);
  if (numeric) return value.toLocaleDateString('es-CO', { day: 'numeric', month: 'short' });
  return value.toLocaleDateString('es-CO', { weekday: 'short' });
}

function formatAxis(cents: number): string {
  const pesos = cents / 100;
  if (pesos >= 1_000_000) return `$${(pesos / 1_000_000).toFixed(1)} M`;
  if (pesos >= 1000) return `$${Math.round(pesos / 1000)} mil`;
  return formatCOP(cents);
}
