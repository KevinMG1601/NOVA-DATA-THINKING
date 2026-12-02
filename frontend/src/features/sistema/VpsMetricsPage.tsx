import { useMutation, useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/app/queryClient';
import { Metric } from '@/components/Metric';
import { RoleGuard } from '@/components/RoleGuard';
import { BrandLoader } from '@/components/BrandLoader';
import { ErrorState } from '@/components/ErrorState';
import { systemService } from '@/services/systemService';
import { formatTime } from '@/utils/dates';

export function VpsMetricsPage() {
  return (
    <RoleGuard roles={['superadmin']}>
      <VpsMetrics />
    </RoleGuard>
  );
}

function VpsMetrics() {
  const query = useQuery({
    queryKey: queryKeys.vps,
    queryFn: systemService.vps,
    refetchInterval: 15_000,
  });
  const metrics = query.data;

  return (
    <div className="stack">
      <div className="heading">
        <div>
          <h1>Servidor</h1>
          <p>Uso de la VPS donde corre la operación. Se actualiza solo.</p>
        </div>
        <button type="button" className="btn btn-secondary" onClick={() => void query.refetch()} disabled={query.isFetching}>
          {query.isFetching ? 'Actualizando…' : 'Actualizar'}
        </button>
      </div>
      {query.isLoading ? <BrandLoader message="Leyendo el servidor…" /> : null}
      {query.isError ? (
        <ErrorState message={query.error instanceof Error ? query.error.message : 'No se pudieron leer las métricas.'} actionLabel="Reintentar" onAction={() => void query.refetch()} />
      ) : null}
      {metrics ? (
        <>
          <div className="metrics">
            <Metric label="Equipo" value={metrics.hostname} hint={`${metrics.platform} · ${metrics.arch} · ${metrics.cpu_count} CPU`} />
            <Metric label="Tiempo encendido" value={metrics.uptime_label} hint={formatTime(metrics.collected_at) || metrics.collected_at} />
            <Metric
              tone={metrics.memory.used_percent >= 90 ? 'danger' : metrics.memory.used_percent >= 75 ? 'warn' : 'ok'}
              label="Memoria"
              value={`${metrics.memory.used_percent} %`}
              hint={`${metrics.memory.used_label} de ${metrics.memory.total_label}`}
            />
            <Metric
              tone={metrics.disk && metrics.disk.used_percent >= 90 ? 'danger' : metrics.disk && metrics.disk.used_percent >= 75 ? 'warn' : 'ok'}
              label="Disco"
              value={metrics.disk ? `${metrics.disk.used_percent} %` : '—'}
              hint={metrics.disk ? `${metrics.disk.used_label} de ${metrics.disk.total_label}` : 'El sistema no informó el disco'}
            />
          </div>
          <section className="section-card stack">
            <h2>Carga y proceso</h2>
            <div className="detail-grid">
              <div><small>1 min</small><strong>{metrics.load.one}</strong></div>
              <div><small>5 min</small><strong>{metrics.load.five}</strong></div>
              <div><small>15 min</small><strong>{metrics.load.fifteen}</strong></div>
              <div><small>Memoria de la API</small><strong>{metrics.process_rss_label}</strong></div>
            </div>
            <UsageBar label="Memoria usada" percent={metrics.memory.used_percent} detail={`${metrics.memory.free_label} libres`} />
            {metrics.disk ? <UsageBar label="Disco usado" percent={metrics.disk.used_percent} detail={`${metrics.disk.free_label} libres`} /> : null}
          </section>
        </>
      ) : null}
      <BackupPanel />
    </div>
  );
}

function BackupPanel() {
  const backup = useMutation({ mutationFn: systemService.downloadBackup });
  return (
    <section className="section-card stack backup-panel">
      <div>
        <h2>Copia de seguridad</h2>
        <p className="help">
          Descarga una copia de la base de datos a este dispositivo. Contiene datos financieros y de usuarios:
          guárdala en un lugar seguro y no la compartas. No incluye las fotos de evidencia.
        </p>
      </div>
      <button type="button" className="btn btn-primary" onClick={() => backup.mutate()} disabled={backup.isPending}>
        {backup.isPending ? 'Generando copia…' : 'Descargar backup'}
      </button>
      {backup.isSuccess ? <p className="help" role="status">Copia descargada: {backup.data}</p> : null}
      {backup.isError ? (
        <p className="field-error" role="alert">
          {backup.error instanceof Error ? backup.error.message : 'No se pudo generar el backup.'}
        </p>
      ) : null}
    </section>
  );
}

function UsageBar({ label, percent, detail }: { label: string; percent: number; detail: string }) {
  const width = Math.max(0, Math.min(100, percent));
  return (
    <div className="stack">
      <div className="kv-row"><span>{label}</span><b>{detail}</b></div>
      <div className="upload-bar" aria-hidden="true"><span style={{ width: `${width}%` }} /></div>
    </div>
  );
}
