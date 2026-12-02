import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { NotificationItem } from '@/types';
import { queryKeys } from '@/app/queryClient';
import { notificationService } from '@/services/notificationService';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { nameOf } from '@/utils/names';
import { formatRelative } from '@/utils/dates';
import { EmptyState } from '@/components/EmptyState';
import { PushEnableCard } from '@/features/notificaciones/PushEnableCard';

const KIND_LABEL = {
  cash: 'Cuadre',
  losses: 'Baja',
  expenses: 'Gasto',
} as const;

const FILTERS = [
  { id: 'all', label: 'Todas' },
  { id: 'unread', label: 'Sin leer' },
  { id: 'read', label: 'Leídas' },
  { id: 'cash', label: 'Cuadres' },
  { id: 'losses', label: 'Bajas' },
  { id: 'expenses', label: 'Gastos' },
] as const;

export function NotificationsPage() {
  const { branches } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]['id']>('all');
  const { data: items = [], refetch, isFetching } = useQuery({
    queryKey: queryKeys.notifications,
    queryFn: notificationService.list,
  });
  const mutation = useMutation({
    mutationFn: notificationService.markRead,
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
    },
  });
  const markAll = useMutation({
    mutationFn: notificationService.markAllRead,
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: queryKeys.notifications });
      const previous = queryClient.getQueryData<NotificationItem[]>(queryKeys.notifications);
      queryClient.setQueryData<NotificationItem[]>(queryKeys.notifications, (current) =>
        (current || []).map((item) => ({ ...item, read: true })),
      );
      return { previous };
    },
    onError: (_error, _vars, context) => {
      if (context?.previous) queryClient.setQueryData(queryKeys.notifications, context.previous);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.notifications });
      push('Todas las notificaciones quedaron como leídas.');
    },
  });

  function open(item: NotificationItem) {
    if (!item.read) mutation.mutate(item.id);
    if (item.kind === 'cash') navigate(`/app/cuadres/${item.record_id}`);
    else if (item.kind === 'losses') navigate(`/app/bajas/${item.record_id}`);
    else navigate('/app/gastos');
  }

  const unread = items.filter((item) => !item.read).length;
  const visible = useMemo(() => items.filter((item) => {
    if (filter === 'unread') return !item.read;
    if (filter === 'read') return item.read;
    if (filter === 'all') return true;
    return item.kind === filter;
  }), [items, filter]);

  return (
    <div className="stack detail-page">
      <div className="heading">
        <div>
          <h1>Notificaciones</h1>
          <p>{unread ? `${unread} sin leer` : 'Todo al día'} · Avisos de tus sedes</p>
        </div>
        <div className="actions" style={{ marginTop: 0 }}>
          {unread ? (
            <button
              type="button"
              className="btn btn-secondary"
              disabled={markAll.isPending}
              onClick={() => markAll.mutate()}
            >
              Marcar todas como leídas
            </button>
          ) : null}
          <button type="button" className="btn btn-secondary" onClick={() => void refetch()} disabled={isFetching}>
            Actualizar
          </button>
        </div>
      </div>

      <PushEnableCard />

      <div className="notice-filters">
        {FILTERS.map((item) => (
          <button
            type="button"
            key={item.id}
            className={`notice-filter${filter === item.id ? ' active' : ''}`}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
            {item.id === 'unread' && unread ? <span>{unread}</span> : null}
          </button>
        ))}
      </div>

      {!visible.length ? (
        <section className="section-card">
          <EmptyState message={items.length ? 'No hay avisos en este filtro.' : 'No tienes notificaciones por ahora.'} />
        </section>
      ) : (
        <div className="notice-list">
          {visible.map((item) => (
            <article className={`notice-card ${item.read ? 'read' : 'unread'}`} key={item.id}>
              <button type="button" className="notice-main" onClick={() => open(item)}>
                <span className={`notice-kind ${item.kind}`}>{KIND_LABEL[item.kind]}</span>
                <div className="notice-copy">
                  <div className="notice-title">
                    <b>{item.title}</b>
                    {item.read ? null : <span className="notice-dot" aria-label="Sin leer" />}
                  </div>
                  <p>{item.message}</p>
                  <small>{nameOf(branches, item.branch)}{item.date ? ` · ${item.date}` : ''} · {formatRelative(item.at)}</small>
                </div>
              </button>
              <div className="notice-actions">
                <button type="button" className="btn btn-secondary" onClick={() => open(item)}>
                  Ver {KIND_LABEL[item.kind].toLowerCase()}
                </button>
                {item.read ? null : (
                  <button type="button" className="btn btn-ghost" onClick={() => mutation.mutate(item.id)}>
                    Marcar leída
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
