import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useSearchParams } from 'react-router-dom';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DateInput } from '@/components/DateInput';
import { RoleGuard } from '@/components/RoleGuard';
import { useAuth } from '@/context/AuthContext';
import { epicoService, type EpicoConciliation } from '@/services/epicoService';
import { reportService, type SavedReportFile } from '@/services/reportService';
import { formatDateRange, todayBogota } from '@/utils/dates';
import { formatCOP } from '@/utils/money';
import { currentMonthFilters } from '@/utils/periods';
import { DAY_ROLES } from '@/utils/routeAccess';
import {
  filterSavedReports,
  lastReportWhen,
  latestReport,
  reportChecklist,
  reportChips,
  reportKind,
  screenReportTab,
  reportTabLabel,
  reportTitle,
  reportsThisMonth,
  type ReportTab,
} from './reportsLayout';

function openPdf(blob: Blob, filename: string, download: boolean) {
  const url = URL.createObjectURL(blob);
  if (download) {
    const link = document.createElement('a');
    link.href = url;
    link.download = filename || 'reporte.pdf';
    link.click();
  } else {
    const popup = window.open(url, '_blank');
    if (!popup) {
      const link = document.createElement('a');
      link.href = url;
      link.target = '_blank';
      link.click();
    }
  }
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

const TABS: ReportTab[] = ['gastos', 'conciliacion'];

export function ReportsPage() {
  return (
    <RoleGuard roles={DAY_ROLES}>
      <Reports />
    </RoleGuard>
  );
}

function Reports() {
  const [params, setParams] = useSearchParams();
  const requested = params.get('tipo');
  const tab = screenReportTab(requested);
  const today = todayBogota();
  const month = currentMonthFilters(today);
  const [date, setDate] = useState(today);
  const [from, setFrom] = useState(month.from);
  const [to, setTo] = useState(month.to);
  const [search, setSearch] = useState('');
  const { branches } = useAuth();
  const kind = reportKind(tab);
  const filesQuery = useQuery({ queryKey: ['reports', 'files', kind], queryFn: () => reportService.files(kind) });
  const files = filesQuery.data || [];
  const monthCount = reportsThisMonth(files, today);
  const latest = latestReport(files);
  const branchName = (id: string) => branches.find((item) => item.id === id)?.name || id;
  const rangeInvalid = tab === 'conciliacion' && from > to;

  function openTab(next: ReportTab) {
    setSearch('');
    setParams({ tipo: next });
  }

  function clearForm() {
    const now = todayBogota();
    const next = currentMonthFilters(now);
    setDate(now);
    setFrom(next.from);
    setTo(next.to);
  }

  return (
    <div className="stack reports">
      <div className="heading">
        <div>
          <h1>Reportes</h1>
          <p>Genera el PDF, guárdalo y vuelve a él cuando lo necesites.</p>
        </div>
        <div className="heading-meta">
          <span>{latest ? `Último PDF · ${lastReportWhen(latest.created_at, today)}` : 'Sin PDF todavía'}</span>
          <span>{monthCount} guardado{monthCount === 1 ? '' : 's'} este mes</span>
        </div>
      </div>
      <div className="reports-kpis">
        <article className="metric neutral"><div className="label">PDFs este mes</div><strong>{monthCount}</strong></article>
        <article className="metric neutral"><div className="label">Alcance</div><strong>Todas las sedes</strong></article>
        <article className="metric neutral"><div className="label">Tipo activo</div><strong>{reportTabLabel(tab)}</strong></article>
      </div>
      <div className="period-chips reports-tabs">
        {TABS.map((item) => (
          <button key={item} type="button" className={`btn ${tab === item ? 'btn-primary' : 'btn-secondary'}`} onClick={() => openTab(item)}>
            {reportTabLabel(item)}
          </button>
        ))}
      </div>
      <div className="reports-split">
        <section className="section-card stack">
          <div>
            <h2>Nuevo PDF</h2>
            <p className="lead">
              {tab === 'conciliacion'
                ? 'Compara la venta del sistema (cuadres confirmados) con Epico, día a día y por sede. Puede tardar varios minutos.'
                : 'Elige la fecha. Solo entran gastos de cuadres confirmados.'}
            </p>
          </div>
          {tab === 'gastos' ? <DateInput label="Fecha" value={date} onChange={(event) => setDate(event.target.value)} /> : null}
          {tab === 'conciliacion' ? (
            <div className="reports-fields">
              <DateInput label="Desde" value={from} onChange={(event) => setFrom(event.target.value)} />
              <DateInput label="Hasta" value={to} onChange={(event) => setTo(event.target.value)} />
            </div>
          ) : null}
          {rangeInvalid ? <div className="error">La fecha inicial no puede ser posterior a la final.</div> : null}
          <Checklist items={reportChecklist(tab)} />
          {tab === 'conciliacion' ? <ConciliationPanel from={from} to={to} disabled={rangeInvalid} onClear={clearForm} /> : (
            <GenerateRow
              kind={kind}
              disabled={false}
              busyHint="Generando PDF…"
              idleLabel="Generar PDF"
              onSave={() => reportService.saveExpenses(date)}
              onClear={clearForm}
            />
          )}
        </section>
        <SavedPdfs
          kind={kind}
          files={files}
          loading={filesQuery.isLoading}
          search={search}
          onSearch={setSearch}
          branchName={branchName}
        />
      </div>
    </div>
  );
}

function Checklist({ items }: { items: string[] }) {
  return (
    <div className="report-includes">
      <strong>Qué incluye este PDF</strong>
      <ul>
        {items.map((item) => (
          <li key={item}>
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M5 12l5 5L20 7" />
            </svg>
            {item}
          </li>
        ))}
      </ul>
    </div>
  );
}

function ConciliationPanel({
  from,
  to,
  disabled,
  onClear,
}: {
  from: string;
  to: string;
  disabled: boolean;
  onClear: () => void;
}) {
  const preview = useQuery({
    queryKey: ['epico', 'conciliation', from, to],
    queryFn: () => epicoService.conciliation(from, to),
    enabled: false,
  });

  return (
    <div className="stack">
      <p className="help">Esto puede tardar varios minutos. No cierres la página mientras se genera.</p>
      <GenerateRow
        kind="epico_conciliation"
        disabled={disabled}
        busyHint="Generando reporte… No cierres la página."
        idleLabel={preview.isError ? 'Reintentar PDF' : 'Generar PDF'}
        lockExtras
        onSave={() => reportService.saveEpicoConciliation(from, to)}
        onClear={onClear}
        onPreview={() => preview.refetch()}
        previewPending={preview.isFetching}
        previewError={preview.isError ? (preview.error instanceof Error ? preview.error.message : 'No se pudo leer la conciliación.') : ''}
      />
      {preview.data ? <ConciliationPreview data={preview.data} /> : null}
    </div>
  );
}

function ConciliationPreview({ data }: { data: EpicoConciliation }) {
  const warnings = useMemo(
    () => data.rows.filter((row) => row.cash_status !== 'ok' || !row.epico_ok),
    [data.rows],
  );
  return (
    <div className="stack conciliation-preview">
      <div className="metrics">
        <article className="metric info"><div className="label">Sistema</div><strong>{formatCOP(data.totals.cash_sales_cents)}</strong><small>{formatDateRange(data.from, data.to)}</small></article>
        <article className="metric ok"><div className="label">Epico</div><strong>{formatCOP(data.totals.epico_sales_cents)}</strong></article>
        <article className={`metric ${data.totals.diff_cents < 0 ? 'danger' : data.totals.diff_cents > 0 ? 'warn' : 'neutral'}`}>
          <div className="label">Diferencia</div>
          <strong>{formatCOP(data.totals.diff_cents)}</strong>
          <small>{data.totals.days_without_confirmed} sin confirmados</small>
        </article>
      </div>
      {warnings.length ? (
        <p className="field-error" role="status">
          {warnings.length} fila{warnings.length === 1 ? '' : 's'} con aviso (sin confirmados, sin cuadres o Epico falló).
        </p>
      ) : null}
      <div className="conciliation-table-wrap">
        <table className="data conciliation-table">
          <thead>
            <tr>
              <th>Fecha</th>
              <th>Sede</th>
              <th>Sistema</th>
              <th>Epico</th>
              <th>Diff</th>
              <th>Aviso</th>
            </tr>
          </thead>
          <tbody>
            {data.rows.map((row) => (
              <tr key={`${row.branch}-${row.date}`} className={row.cash_status === 'ok' && row.epico_ok ? undefined : 'is-warn'}>
                <td>{row.date}</td>
                <td>{row.sede}</td>
                <td>{formatCOP(row.cash_sales_cents)}</td>
                <td>{row.epico_sales_cents == null ? '—' : formatCOP(row.epico_sales_cents)}</td>
                <td className={row.diff_cents != null && row.diff_cents < 0 ? 'year-down' : row.diff_cents != null && row.diff_cents > 0 ? 'year-up' : undefined}>
                  {row.diff_cents == null ? '—' : formatCOP(row.diff_cents)}
                </td>
                <td>
                  {[
                    row.cash_status === 'sin_confirmados' ? 'Sin confirmados' : '',
                    row.cash_status === 'sin_cuadres' ? 'Sin cuadres' : '',
                    row.epico_ok ? '' : (row.epico_error || 'Epico falló'),
                    row.categories_incomplete && row.confirmed_count ? 'Sin desglose' : '',
                  ].filter(Boolean).join(' · ') || 'OK'}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function GenerateRow({
  kind,
  disabled,
  onSave,
  onClear,
  busyHint = 'Generando PDF…',
  idleLabel = 'Generar PDF',
  lockExtras = false,
  onPreview,
  previewPending,
  previewError,
}: {
  kind: string;
  disabled?: boolean;
  onSave: () => Promise<unknown>;
  onClear: () => void;
  busyHint?: string;
  idleLabel?: string;
  lockExtras?: boolean;
  onPreview?: () => void;
  previewPending?: boolean;
  previewError?: string;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const [okMessage, setOkMessage] = useState('');
  const mutation = useMutation({
    mutationFn: onSave,
    onMutate: () => {
      setError('');
      setOkMessage('');
    },
    onSuccess: async (file) => {
      setError('');
      const saved = file as SavedReportFile | undefined;
      setOkMessage(saved?.title ? `Reporte guardado: ${saved.title}` : 'Reporte guardado.');
      await queryClient.invalidateQueries({ queryKey: ['reports', 'files', kind] });
    },
    onError: (err: Error) => {
      setOkMessage('');
      setError(err.message || 'No se pudo generar el reporte. Intenta de nuevo.');
    },
  });
  const busy = mutation.isPending;
  return (
    <div className="stack reports-generate">
      {busy ? <p className="help" role="status">{busyHint}</p> : null}
      <div className="reports-generate-actions">
        <button
          type="button"
          className="btn btn-primary"
          disabled={disabled || busy}
          onClick={() => mutation.mutate()}
        >
          {busy ? 'Generando…' : (error ? 'Reintentar' : idleLabel)}
        </button>
        {onPreview ? (
          <button type="button" className="btn btn-secondary" disabled={disabled || busy || previewPending} onClick={onPreview}>
            {previewPending ? 'Leyendo…' : 'Vista previa'}
          </button>
        ) : null}
        <button type="button" className="btn btn-secondary" disabled={busy && lockExtras} onClick={onClear}>Limpiar</button>
      </div>
      {error ? (
        <div className="error" role="alert">
          <strong>No se guardó el reporte.</strong>
          <pre className="report-error-log">{error}</pre>
        </div>
      ) : null}
      {previewError ? <div className="error" role="alert">{previewError}</div> : null}
      {okMessage ? <p className="help" role="status">{okMessage}</p> : null}
    </div>
  );
}

function SavedPdfs({
  kind, files, loading, search, onSearch, branchName,
}: {
  kind: string;
  files: SavedReportFile[];
  loading: boolean;
  search: string;
  onSearch: (value: string) => void;
  branchName: (id: string) => string;
}) {
  const { role } = useAuth();
  const canDelete = role === 'superadmin' || role === 'tesoreria';
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const [pendingDelete, setPendingDelete] = useState<string | null>(null);
  const visible = filterSavedReports(files, search, branchName);
  const remove = useMutation({
    mutationFn: (id: string) => reportService.remove(id),
    onSuccess: async () => {
      setError('');
      setPendingDelete(null);
      await queryClient.invalidateQueries({ queryKey: ['reports', 'files', kind] });
    },
    onError: (err: Error) => setError(err.message),
  });

  async function useFile(id: string, download: boolean) {
    setError('');
    try {
      const file = await reportService.download(id);
      openPdf(file.blob, file.filename, download);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo abrir el PDF.');
    }
  }

  return (
    <section className="section-card stack">
      <div className="panel-head">
        <div>
          <h2>PDF guardados</h2>
          <p className="lead">Ábrelos, descárgalos o elimínalos. El contenido vive en el archivo.</p>
        </div>
        <span className="pill">{files.length}</span>
      </div>
      <label className="field">
        Buscar
        <input value={search} placeholder="Buscar por fecha o sede" onChange={(event) => onSearch(event.target.value)} />
      </label>
      {loading ? <p className="help">Cargando archivos…</p> : null}
      {!loading && !files.length ? <p className="help">Todavía no hay un PDF de este reporte. Al generarlo queda guardado.</p> : null}
      {!loading && files.length > 0 && !visible.length ? <p className="help">Ningún PDF coincide con la búsqueda.</p> : null}
      {error ? <div className="error">{error}</div> : null}
      <ul className="report-saved">
        {visible.map((file) => (
          <li key={file.id}>
            <div>
              <strong>{reportTitle(file)}</strong>
              <span className="report-chips">
                {reportChips(file, branchName).map((chip) => <span key={chip}>{chip}</span>)}
              </span>
              <small>Generado {lastReportWhen(file.created_at, todayBogota())}</small>
            </div>
            <div className="report-icon-actions">
              <button type="button" className="report-icon report-icon--view" aria-label="Ver PDF" onClick={() => void useFile(file.id, false)}>
                <EyeIcon />
              </button>
              <button type="button" className="report-icon" aria-label="Descargar PDF" onClick={() => void useFile(file.id, true)}>
                <DownloadIcon />
              </button>
              {canDelete ? (
                <button type="button" className="report-icon report-icon--danger" aria-label="Eliminar PDF" disabled={remove.isPending} onClick={() => setPendingDelete(file.id)}>
                  <TrashIcon />
                </button>
              ) : null}
            </div>
          </li>
        ))}
      </ul>
      <p className="help">Ver abre el PDF en otra pestaña. Eliminar pide confirmación.</p>
      <ConfirmDialog
        open={Boolean(pendingDelete)}
        title="Eliminar PDF"
        message="Se borra este archivo guardado. No se puede recuperar."
        confirmLabel="Eliminar"
        danger
        busy={remove.isPending}
        onClose={() => setPendingDelete(null)}
        onConfirm={() => { if (pendingDelete) remove.mutate(pendingDelete); }}
      />
    </section>
  );
}

function EyeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M2.8 12S6.2 6.8 12 6.8 21.2 12 21.2 12 17.8 17.2 12 17.2 2.8 12 2.8 12Z" />
      <circle cx="12" cy="12" r="2.6" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M12 4.5v10" />
      <path d="M8.2 11.2 12 15l3.8-3.8" />
      <path d="M5 18.5h14" />
    </svg>
  );
}

function TrashIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
      <path d="M4 7h16M9 7V5h6v2M7 7l1 13h8l1-13" />
    </svg>
  );
}
