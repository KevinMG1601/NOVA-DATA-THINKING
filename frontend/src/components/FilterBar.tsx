import { useState, type ReactNode } from 'react';
import { useAuth } from '@/context/AuthContext';
import { CASH_ADMIN_CORRECTION, CASH_CASHIER_CORRECTION, CASH_CONFIRMED, CASH_CORRECTIONS_PENDING } from '@/types';
import { can } from '@/utils/roles';
import { inAdminQueue, inTreasuryQueue } from '@/utils/cashStatus';
import { confirmedDifferenceCents } from '@/utils/difference';
import { DateRangePicker } from '@/components/DateRangePicker';

export type CashStateFilter = '' | 'created' | 'reviewed' | 'confirmed' | 'shortage' | 'correction' | 'draft';

export interface ListFilters {
  branch: string;
  from: string;
  to: string;
  week: string;
  shift: string;
  cashier: string;
  cashState: CashStateFilter;
}

export const emptyFilters: ListFilters = { branch: '', from: '', to: '', week: '', shift: '', cashier: '', cashState: '' };

export const CASH_STATE_OPTIONS: Array<{ id: CashStateFilter; label: string }> = [
  { id: '', label: 'Todas' },
  { id: 'created', label: 'Por revisar' },
  { id: 'reviewed', label: 'Por confirmar' },
  { id: 'correction', label: 'Corrección' },
  { id: 'confirmed', label: 'Confirmados' },
  { id: 'shortage', label: 'Con faltante' },
];

interface FilterBarProps {
  value: ListFilters;
  onChange: (next: ListFilters) => void;
  showCashFields?: boolean;
  /** Select de estado del cuadre (reemplaza la jornada en el filtro). */
  showState?: boolean;
  /** Si es false, no muestra el selector de sede aunque el usuario tenga varias. */
  showBranch?: boolean;
  cashiers?: Array<{ id: string; name: string }>;
  extra?: ReactNode;
  /** Filtros a los que vuelve «Limpiar». Por defecto, todo vacío. */
  defaults?: ListFilters;
}

export function CashStateFilters({
  value,
  counts,
  onChange,
}: {
  value: CashStateFilter;
  counts?: Partial<Record<CashStateFilter, number>>;
  onChange: (next: CashStateFilter) => void;
}) {
  return (
    <div className="notice-filters cash-state-filters">
      {CASH_STATE_OPTIONS.map((option) => {
        const count = counts?.[option.id];
        return (
          <button
            type="button"
            key={option.id || 'all'}
            className={`notice-filter${value === option.id ? ' active' : ''}`}
            onClick={() => onChange(option.id)}
          >
            {option.label}
            {option.id && count ? <span>{count}</span> : null}
          </button>
        );
      })}
    </div>
  );
}

export function FilterBar({
  value,
  onChange,
  showCashFields,
  showState,
  showBranch = true,
  cashiers = [],
  extra,
  defaults = emptyFilters,
}: FilterBarProps) {
  const { branches, role } = useAuth();
  const [open, setOpen] = useState(false);
  const set = <K extends keyof ListFilters>(key: K, next: ListFilters[K]) => {
    onChange({ ...value, [key]: next, ...(key === 'from' || key === 'to' ? { week: '' } : {}) });
  };
  const showBranchField = showBranch && branches.length > 1;
  const active = [showBranchField ? value.branch : '', value.from || value.to, value.cashier, value.cashState].filter(Boolean).length;
  return (
    <div className="filters-wrap">
      <button type="button" className="btn btn-secondary filters-toggle" onClick={() => setOpen((next) => !next)}>
        {open ? 'Ocultar filtros' : active ? `Filtros (${active})` : 'Filtros'}
      </button>
      <div className={`filters ${open ? 'open' : ''}`}>
        {showBranchField ? (
          <label className="field">
            Sede
            <select value={value.branch} onChange={(event) => set('branch', event.target.value)}>
              <option value="">Todas mis sedes</option>
              {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
          </label>
        ) : null}
        <div className="field filters-period">
          <span>Período</span>
          <DateRangePicker
            from={value.from}
            to={value.to}
            onChange={(range) => onChange({ ...value, from: range.from, to: range.to, week: '' })}
          />
        </div>
        {showState ? (
          <label className="field">
            Estado
            <select value={value.cashState} onChange={(event) => set('cashState', event.target.value as CashStateFilter)}>
              {CASH_STATE_OPTIONS.map((option) => (
                <option key={option.id || 'all'} value={option.id}>{option.label}</option>
              ))}
            </select>
          </label>
        ) : null}
        {showCashFields && can(role ?? undefined, 'administrador', 'tesoreria', 'gerencia') ? (
          <label className="field">
            Cajero
            <select value={value.cashier} onChange={(event) => set('cashier', event.target.value)}>
              <option value="">Todos</option>
              {cashiers.map((user) => <option key={user.id} value={user.id}>{user.name}</option>)}
            </select>
          </label>
        ) : null}
        {extra}
        <button type="button" className="btn btn-secondary filters-clear" onClick={() => onChange({ ...defaults, branch: showBranchField ? '' : value.branch })}>Limpiar</button>
      </div>
    </div>
  );
}

export function matchesFilters<T extends {
  branch: string;
  date: string;
  shift?: string;
  cashier?: string;
  status?: string;
  difference?: number | null;
  discount_cents?: number | null;
  review_return_to?: string | null;
}>(row: T, filters: ListFilters): boolean {
  if (filters.branch && row.branch !== filters.branch) return false;
  if (filters.from && row.date < filters.from) return false;
  if (filters.to && row.date > filters.to) return false;
  if (filters.shift && row.shift !== filters.shift) return false;
  if (filters.cashier && row.cashier !== filters.cashier) return false;
  const statusView = { status: row.status || '', review_return_to: row.review_return_to };
  if (filters.cashState === 'created' && !inAdminQueue(statusView)) return false;
  if (filters.cashState === 'reviewed' && !inTreasuryQueue(statusView)) return false;
  if (filters.cashState === 'correction' && ![CASH_CASHIER_CORRECTION, CASH_ADMIN_CORRECTION, CASH_CORRECTIONS_PENDING].includes(row.status || '')) return false;
  if (filters.cashState === 'confirmed' && row.status !== CASH_CONFIRMED) return false;
  if (filters.cashState === 'shortage' && !((confirmedDifferenceCents(row) || 0) < 0)) return false;
  return true;
}
