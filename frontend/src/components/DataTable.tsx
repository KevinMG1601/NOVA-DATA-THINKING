import { useMemo, useState, type ReactNode } from 'react';
import {
  createPaginatedRowModel,
  createSortedRowModel,
  rowPaginationFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
  type ColumnDef,
  type SortFn,
} from '@tanstack/react-table';
import { EmptyState } from '@/components/EmptyState';

type SortValue = string | number | null | undefined;

export interface Column<T> {
  key: string;
  header: string;
  render?: (row: T) => ReactNode;
  className?: string;
  /** Alinea cifras y totales a la derecha. */
  align?: 'right' | 'center';
  /**
   * Valor con el que se ordena la columna. Sin él, se ordena por `row[key]`
   * cuando la columna no tiene `render`; con `render` no se ordena.
   */
  sortValue?: (row: T) => SortValue;
  /** Fuerza o desactiva el ordenamiento de la columna. */
  sortable?: boolean;
}

interface DataTableProps<T> {
  rows: T[];
  columns: Array<Column<T>>;
  empty: string;
  rowKey: (row: T) => string;
  /** Filas por página al abrir. Por defecto 25. */
  pageSize?: number;
  /** `false` muestra todas las filas recibidas, sin paginador. */
  paginate?: boolean;
  /** Orden con el que abre la tabla. Sin él se respeta el orden recibido. */
  initialSort?: { key: string; desc?: boolean };
  /** Si se define, la fila completa abre el registro. */
  onRowClick?: (row: T) => void;
  /** Celdas de la fila de totales, en el mismo orden que `columns`. */
  footer?: ReactNode[];
}

interface Entry<T> {
  id: string;
  row: T;
  sort: Record<string, string | number | undefined>;
}

const PAGE_SIZES = [10, 25, 50, 100];

export interface TablePagination {
  pageIndex: number;
  pageSize: number;
}

/** Deja la página dentro del rango. Si el filtro achica la lista, no se queda en una página vacía. */
export function resolvePagination(current: TablePagination, rowCount: number): TablePagination & { pageCount: number } {
  const pageSize = Math.max(1, current.pageSize);
  const pageCount = Math.max(1, Math.ceil(rowCount / pageSize));
  const pageIndex = Math.min(Math.max(0, current.pageIndex), pageCount - 1);
  return { pageIndex, pageSize, pageCount };
}
const collator = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

const sortFn_es: SortFn<any, any> = (rowA, rowB, columnId) => {
  const a = rowA.getValue<string | number | undefined>(columnId);
  const b = rowB.getValue<string | number | undefined>(columnId);
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return collator.compare(String(a ?? ''), String(b ?? ''));
};

// Los features viven fuera del componente: TanStack exige referencias estables.
const features = tableFeatures({
  rowSortingFeature,
  rowPaginationFeature,
  sortedRowModel: createSortedRowModel(),
  paginatedRowModel: createPaginatedRowModel(),
  sortFns: { es: sortFn_es },
});

function isSortable<T>(column: Column<T>): boolean {
  if (column.sortable !== undefined) return column.sortable;
  return Boolean(column.sortValue || (!column.render && column.header));
}

function sortValueOf<T>(column: Column<T>, row: T): string | number | undefined {
  const raw = column.sortValue ? column.sortValue(row) : (row as Record<string, unknown>)[column.key];
  if (raw == null || raw === '') return undefined;
  if (typeof raw === 'number' || typeof raw === 'string') return raw;
  return String(raw);
}

function sameEntries<T>(a: Array<Entry<T>>, b: Array<Entry<T>>): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  return a.every((item, index) => {
    const other = b[index];
    if (!other || item.row !== other.row || item.id !== other.id) return false;
    const keys = Object.keys(item.sort);
    if (keys.length !== Object.keys(other.sort).length) return false;
    return keys.every((key) => item.sort[key] === other.sort[key]);
  });
}

function cellClass<T>(column: Column<T>): string | undefined {
  const parts = [column.className, column.align ? `cell-${column.align}` : ''].filter(Boolean);
  return parts.length ? parts.join(' ') : undefined;
}

function SortIcon({ direction }: { direction: false | 'asc' | 'desc' }) {
  return (
    <svg className={`sort-icon${direction ? ' is-active' : ''}`} viewBox="0 0 12 16" aria-hidden="true">
      <path d="M6 2 2.5 6.5h7z" className={direction === 'asc' ? 'on' : ''} />
      <path d="M6 14 9.5 9.5h-7z" className={direction === 'desc' ? 'on' : ''} />
    </svg>
  );
}

export function DataTable<T>({ rows, columns, empty, rowKey, pageSize = 25, paginate = true, initialSort, onRowClick, footer }: DataTableProps<T>) {
  const [pagination, setPagination] = useState<TablePagination>({ pageIndex: 0, pageSize });
  // Las filas se envuelven con sus valores de orden ya calculados. Así TanStack
  // recibe columnas fijas y los datos sólo cambian cuando cambia su contenido.
  const nextEntries = rows.map<Entry<T>>((row) => ({
    id: rowKey(row),
    row,
    sort: Object.fromEntries(
      columns.filter(isSortable).map((column) => [column.key, sortValueOf(column, row)]),
    ),
  }));
  const [stableEntries, setStableEntries] = useState(nextEntries);
  const sameAsStable = sameEntries(stableEntries, nextEntries);
  if (!sameAsStable) setStableEntries(nextEntries);
  const entries = sameAsStable ? stableEntries : nextEntries;

  const signature = columns.map((column) => `${column.key}:${isSortable(column) ? 1 : 0}`).join('|');
  const tableColumns = useMemo<Array<ColumnDef<typeof features, Entry<T>, unknown>>>(
    () => signature.split('|').map((part) => {
      const split = part.lastIndexOf(':');
      const key = part.slice(0, split);
      const flag = part.slice(split + 1);
      return {
        id: key,
        header: key,
        accessorFn: (entry: Entry<T>) => entry.sort[key],
        enableSorting: flag === '1',
        enableMultiSort: false,
        sortFn: 'es',
        sortUndefined: 'last',
      };
    }),
    [signature],
  );

  const rowIdentity = entries.map((entry) => entry.id).join('\0');
  const [pageIdentity, setPageIdentity] = useState(rowIdentity);
  if (pageIdentity !== rowIdentity) {
    setPageIdentity(rowIdentity);
    setPagination((current) => current.pageIndex === 0 ? current : { ...current, pageIndex: 0 });
  }
  const resolved = resolvePagination(
    pageIdentity === rowIdentity ? pagination : { ...pagination, pageIndex: 0 },
    entries.length,
  );

  const table = useTable({
    features,
    columns: tableColumns,
    data: entries,
    getRowId: (entry) => entry.id,
    state: { pagination: { pageIndex: resolved.pageIndex, pageSize: resolved.pageSize } },
    onPaginationChange: (updater) => {
      setPagination((current) => {
        const next = typeof updater === 'function' ? updater(current) : updater;
        const resolvedNext = resolvePagination(next, entries.length);
        return { pageIndex: resolvedNext.pageIndex, pageSize: resolvedNext.pageSize };
      });
    },
    autoResetPageIndex: false,
    initialState: {
      sorting: initialSort ? [{ id: initialSort.key, desc: Boolean(initialSort.desc) }] : [],
    },
    manualPagination: !paginate,
    rowCount: entries.length,
  });

  if (!rows.length) return <EmptyState message={empty} />;

  const byKey = new Map(columns.map((column) => [column.key, column]));
  const sorting = table.state.sorting;
  const activeSort = sorting[0];
  const sortableColumns = columns.filter(isSortable);
  const pageIndex = resolved.pageIndex;
  const currentSize = resolved.pageSize;
  const total = entries.length;
  const pageCount = resolved.pageCount;
  const showFooter = paginate;
  const from = total ? pageIndex * currentSize + 1 : 0;
  const to = Math.min(total, (pageIndex + 1) * currentSize);
  const sizes = [...new Set([...PAGE_SIZES, pageSize])].sort((a, b) => a - b);

  return (
    <div className="data-table">
      {sortableColumns.length ? (
        <div className="table-sort-mobile">
          <label className="field">
            Ordenar por
            <select
              value={activeSort?.id ?? ''}
              onChange={(event) => {
                const id = event.target.value;
                table.setSorting(id ? [{ id, desc: activeSort?.desc ?? false }] : []);
              }}
            >
              <option value="">Orden original</option>
              {sortableColumns.map((column) => <option key={column.key} value={column.key}>{column.header}</option>)}
            </select>
          </label>
          <button
            type="button"
            className="btn btn-secondary"
            disabled={!activeSort}
            aria-label={activeSort?.desc ? 'Orden descendente' : 'Orden ascendente'}
            onClick={() => activeSort && table.setSorting([{ id: activeSort.id, desc: !activeSort.desc }])}
          >
            {activeSort?.desc ? '↓' : '↑'}
          </button>
        </div>
      ) : null}
      <div className="table-wrap">
        <table className="data">
          <thead>
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const column = byKey.get(header.column.id);
                  if (!column) return null;
                  const direction = header.column.getIsSorted();
                  const canSort = header.column.getCanSort();
                  const className = [column.className, column.align ? `cell-${column.align}` : '', canSort ? 'is-sortable' : ''].filter(Boolean).join(' ');
                  return (
                    <th
                      key={header.id}
                      className={className || undefined}
                      aria-sort={direction === 'asc' ? 'ascending' : direction === 'desc' ? 'descending' : canSort ? 'none' : undefined}
                    >
                      {canSort ? (
                        <button type="button" className="th-sort" onClick={header.column.getToggleSortingHandler()}>
                          <span>{column.header}</span>
                          <SortIcon direction={direction} />
                        </button>
                      ) : column.header}
                    </th>
                  );
                })}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.map((tableRow) => (
              <tr
                key={tableRow.id}
                className={onRowClick ? 'click' : undefined}
                onClick={onRowClick ? (event) => {
                  if ((event.target as HTMLElement).closest('button, a, input, select, textarea')) return;
                  onRowClick(tableRow.original.row);
                } : undefined}
              >
                {columns.map((column) => (
                  <td key={column.key} className={cellClass(column)} data-label={column.header}>
                    {column.render ? column.render(tableRow.original.row) : String((tableRow.original.row as Record<string, unknown>)[column.key] ?? '')}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {footer?.length ? (
            <tfoot>
              <tr>
                {columns.map((column, index) => (
                  <td key={column.key} className={cellClass(column)} data-label={column.header}>
                    {footer[index] ?? ''}
                  </td>
                ))}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </div>
      {showFooter ? (
        <div className="table-footer">
          <span className="table-range">Mostrando {from}–{to} de {total}</span>
          <label className="table-size">
            Filas por página
            <select value={currentSize} onChange={(event) => table.setPageSize(Number(event.target.value))}>
              {sizes.map((size) => <option key={size} value={size}>{size}</option>)}
            </select>
          </label>
          <div className="table-pages" role="group" aria-label="Paginación">
            <button type="button" className="btn btn-secondary" onClick={() => table.firstPage()} disabled={!table.getCanPreviousPage()} aria-label="Primera página">«</button>
            <button type="button" className="btn btn-secondary" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label="Página anterior">‹</button>
            <span className="table-page-label">Página {pageIndex + 1} de {pageCount}</span>
            <button type="button" className="btn btn-secondary" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label="Página siguiente">›</button>
            <button type="button" className="btn btn-secondary" onClick={() => table.lastPage()} disabled={!table.getCanNextPage()} aria-label="Última página">»</button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
