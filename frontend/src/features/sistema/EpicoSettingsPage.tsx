import { useMemo, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/app/queryClient';
import { RoleGuard } from '@/components/RoleGuard';
import { BrandLoader } from '@/components/BrandLoader';
import { ErrorState } from '@/components/ErrorState';
import { useToast } from '@/context/ToastContext';
import { catalogService } from '@/services/userService';
import { epicoService, type EpicoIntegration, type SaveIntegrationPayload } from '@/services/epicoService';
import type { Branch } from '@/types';

export function EpicoSettingsPage() {
  return (
    <RoleGuard roles={['superadmin']}>
      <EpicoSettings />
    </RoleGuard>
  );
}

function EpicoSettings() {
  const { push } = useToast();
  const client = useQueryClient();

  const branchesQuery = useQuery({ queryKey: queryKeys.branches, queryFn: catalogService.branches });
  const integrationsQuery = useQuery({ queryKey: queryKeys.epicoIntegrations, queryFn: epicoService.integrations });

  const branches = branchesQuery.data ?? [];
  const integrations = integrationsQuery.data ?? [];
  const byBranch = useMemo(() => {
    const map = new Map<string, EpicoIntegration>();
    for (const item of integrations) map.set(item.branchId, item);
    return map;
  }, [integrations]);

  const invalidate = () => client.invalidateQueries({ queryKey: queryKeys.epicoIntegrations });

  if (integrationsQuery.isLoading || branchesQuery.isLoading) {
    return <BrandLoader message="Cargando configuración…" />;
  }
  if (integrationsQuery.isError) {
    return (
      <ErrorState
        message={integrationsQuery.error instanceof Error ? integrationsQuery.error.message : 'No se pudo cargar.'}
        actionLabel="Reintentar"
        onAction={() => void integrationsQuery.refetch()}
      />
    );
  }

  return (
    <div className="stack">
      <div className="heading">
        <div>
          <h1>Integración Epico</h1>
          <p>Conecta cada sede con su POS en Epico para traer las ventas reales. Las credenciales se guardan cifradas.</p>
        </div>
      </div>

      {branches.length === 0 ? (
        <ErrorState title="Sin sedes" message="Primero crea sedes en Configuración." />
      ) : (
        <div className="stack">
          {branches.map((branch) => (
            <SedeCard
              key={branch.id}
              branch={branch}
              integration={byBranch.get(branch.id) ?? null}
              onSaved={() => { invalidate(); push('Credenciales guardadas.'); }}
              onDeleted={() => { invalidate(); push('Integración eliminada.'); }}
              onTested={(msg) => push(msg)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function SedeCard({
  branch,
  integration,
  onSaved,
  onDeleted,
  onTested,
}: {
  branch: Branch;
  integration: EpicoIntegration | null;
  onSaved: () => void;
  onDeleted: () => void;
  onTested: (message: string) => void;
}) {
  const [editing, setEditing] = useState(!integration);
  const [baseUrl, setBaseUrl] = useState(integration?.baseUrl ?? '');
  const [username, setUsername] = useState(integration?.username ?? '');
  const [password, setPassword] = useState('');
  const [enabled, setEnabled] = useState(integration?.enabled ?? true);
  const [openingTime, setOpeningTime] = useState(integration?.openingTime ?? '08:00');
  const [nightCloseTime, setNightCloseTime] = useState(integration?.nightCloseTime ?? '02:00');
  const [kind, setKind] = useState<'web' | 'mysql'>(integration?.kind ?? 'web');
  const [mysqlHost, setMysqlHost] = useState(integration?.mysqlHost ?? '127.0.0.1');
  const [mysqlPort, setMysqlPort] = useState(String(integration?.mysqlPort ?? 3306));
  const [mysqlDatabase, setMysqlDatabase] = useState(integration?.mysqlDatabase ?? '');

  const save = useMutation({
    mutationFn: (payload: SaveIntegrationPayload) => epicoService.saveIntegration(branch.id, payload),
    onSuccess: () => { setPassword(''); setEditing(false); onSaved(); },
  });
  const remove = useMutation({
    mutationFn: () => epicoService.deleteIntegration(branch.id),
    onSuccess: onDeleted,
  });
  const test = useMutation({
    mutationFn: () => epicoService.testIntegration(branch.id),
    onSuccess: (r) => onTested(`${r.sede}: ${r.count} ventas hoy.`),
  });

  const error = save.error ?? remove.error ?? test.error;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const payload: SaveIntegrationPayload = {
      baseUrl: baseUrl.trim(), username: username.trim(), enabled, openingTime, nightCloseTime,
      kind, mysqlHost: mysqlHost.trim(), mysqlPort: Number(mysqlPort) || 3306, mysqlDatabase: mysqlDatabase.trim(),
    };
    if (password) payload.password = password;
    save.mutate(payload);
  }

  return (
    <section className="section-card stack">
      <div className="kv-row">
        <h2>{branch.name}</h2>
        {integration ? (
          <span className={`pill ${integration.enabled ? 'ok' : ''}`}>
            {integration.enabled ? 'Activa' : 'Desactivada'}
          </span>
        ) : (
          <span className="pill">Sin configurar</span>
        )}
      </div>

      {!editing && integration ? (
        <>
          <div className="detail-grid">
            <div><small>Conexión</small><strong>{integration.kind === 'mysql' ? 'MySQL directo (túnel)' : 'Web (login POS)'}</strong></div>
            {integration.kind === 'mysql' ? (
              <div><small>MySQL</small><strong>{integration.mysqlHost}:{integration.mysqlPort} · {integration.mysqlDatabase || '— base'}</strong></div>
            ) : (
              <div><small>Servidor</small><strong>{integration.baseUrl}</strong></div>
            )}
            <div><small>Usuario</small><strong>{integration.username}</strong></div>
            <div><small>Contraseña</small><strong>{integration.hasPassword ? '•••••• (guardada)' : '— falta'}</strong></div>
            <div><small>Horario de ventas</small><strong>{integration.openingTime} → {integration.nightCloseTime} (todo el día)</strong></div>
          </div>
          <div className="actions-row" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-primary" onClick={() => setEditing(true)}>Editar</button>
            <button type="button" className="btn btn-secondary" onClick={() => test.mutate()} disabled={test.isPending}>
              {test.isPending ? 'Probando…' : 'Probar conexión'}
            </button>
            <button type="button" className="btn btn-danger" onClick={() => { if (confirm(`¿Eliminar la integración de ${branch.name}?`)) remove.mutate(); }} disabled={remove.isPending}>
              Eliminar
            </button>
          </div>
        </>
      ) : (
        <form className="stack" onSubmit={submit}>
          <div className="form-grid">
            <label className="field full">
              Tipo de conexión
              <select value={kind} onChange={(e) => setKind(e.target.value as 'web' | 'mysql')}>
                <option value="web">Web (login al POS) — falla si el punto tiene captcha</option>
                <option value="mysql">MySQL directo (túnel SSH) — sin captcha</option>
              </select>
            </label>
            {kind === 'web' ? (
              <label className="field full">
                URL del servidor Epico
                <input value={baseUrl} onChange={(e) => setBaseUrl(e.target.value)} placeholder="https://tu-sede.epico.app" />
              </label>
            ) : (
              <>
                <label className="field">
                  Host MySQL (del túnel)
                  <input value={mysqlHost} onChange={(e) => setMysqlHost(e.target.value)} placeholder="127.0.0.1" />
                </label>
                <label className="field">
                  Puerto
                  <input value={mysqlPort} onChange={(e) => setMysqlPort(e.target.value)} placeholder="13306" inputMode="numeric" />
                </label>
                <label className="field full">
                  Base de datos
                  <input value={mysqlDatabase} onChange={(e) => setMysqlDatabase(e.target.value)} placeholder="wwepic_cali_restaurante_..." />
                </label>
              </>
            )}
            <label className="field">
              {kind === 'mysql' ? 'Usuario MySQL' : 'Usuario del punto'}
              <input value={username} onChange={(e) => setUsername(e.target.value)} placeholder={kind === 'mysql' ? 'ventas_ro' : 'usuario real (no admin)'} required />
            </label>
            <label className="field">
              Contraseña
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={integration ? 'Dejar vacío para conservar' : 'Contraseña del punto'}
                autoComplete="new-password"
              />
            </label>
            <label className="field">
              Hora de apertura
              <input type="time" value={openingTime} onChange={(e) => setOpeningTime(e.target.value || '08:00')} />
            </label>
            <label className="field">
              Cierre nocturno (día siguiente)
              <input type="time" value={nightCloseTime} onChange={(e) => setNightCloseTime(e.target.value || '02:00')} />
            </label>
            <label className="field">
              <span>Estado</span>
              <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} />
                {enabled ? 'Activa' : 'Desactivada'}
              </span>
            </label>
          </div>
          <div className="actions-row" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="submit" className="btn btn-primary" disabled={save.isPending}>
              {save.isPending ? 'Guardando…' : 'Guardar'}
            </button>
            {integration ? (
              <button type="button" className="btn btn-secondary" onClick={() => { setEditing(false); setPassword(''); }}>Cancelar</button>
            ) : null}
          </div>
        </form>
      )}

      {error ? <p className="field-error">{error instanceof Error ? error.message : 'Ocurrió un error.'}</p> : null}
    </section>
  );
}
