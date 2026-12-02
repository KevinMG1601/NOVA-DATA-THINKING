import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/app/queryClient';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { notificationService } from '@/services/notificationService';
import type { PushPreferences } from '@/types';

const KIND_LABEL = {
  cash: 'Cuadres',
  losses: 'Bajas',
  expenses: 'Gastos',
} as const;

export function PushEnableCard() {
  const { status, busy, error, enable, disable } = usePushNotifications();
  const queryClient = useQueryClient();
  const { data: prefs } = useQuery({
    queryKey: queryKeys.pushPreferences,
    queryFn: notificationService.getPreferences,
  });
  const save = useMutation({
    mutationFn: notificationService.savePreferences,
    onSuccess: async (next) => {
      queryClient.setQueryData(queryKeys.pushPreferences, next);
    },
  });

  const copy = {
    demo: {
      title: 'Avisos emergentes',
      text: 'En la demo local solo existe la lista de esta pantalla. Los avisos en el celular se prueban en la web publicada.',
    },
    unavailable: {
      title: 'Avisos emergentes',
      text: 'Este entorno no puede mostrar avisos. Actívalos en https://nova.example.com (en iPhone, instala la app en inicio).',
    },
    denied: {
      title: 'Avisos bloqueados',
      text: 'El navegador bloqueó los avisos. Ábrelos en la configuración del sitio y recarga.',
    },
    off: {
      title: 'Activar avisos en este dispositivo',
      text: 'Elige de qué quieres aviso. Solo aparecen los tipos que te corresponden.',
    },
    on: {
      title: 'Avisos activos en este dispositivo',
      text: 'Marca de qué quieres que te avisemos en el celular.',
    },
  }[status];

  function toggle(kind: keyof typeof KIND_LABEL) {
    if (!prefs) return;
    const next: Pick<PushPreferences, 'cash' | 'losses' | 'expenses'> = {
      cash: prefs.cash,
      losses: prefs.losses,
      expenses: prefs.expenses,
      [kind]: !prefs[kind],
    };
    save.mutate(next);
  }

  return (
    <section className="section-card push-card">
      <div className="push-card-top">
        <div>
          <h2>{copy.title}</h2>
          <p className="lead">{copy.text}</p>
          {error ? <p className="field-error">{error}</p> : null}
        </div>
        {status === 'off' ? (
          <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void enable()}>
            {busy ? 'Activando… en iPhone puede tardar unos segundos' : 'Activar avisos'}
          </button>
        ) : null}
        {status === 'on' ? (
          <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => void disable()}>
            {busy ? 'Quitando…' : 'Dejar de avisar aquí'}
          </button>
        ) : null}
      </div>
      {prefs?.available.length ? (
        <div className="push-kinds" role="group" aria-label="Tipos de aviso">
          {prefs.available.map((kind) => (
            <button
              type="button"
              key={kind}
              className={`push-kind${prefs[kind] ? ' on' : ''}`}
              disabled={save.isPending}
              onClick={() => toggle(kind)}
            >
              {KIND_LABEL[kind]}
            </button>
          ))}
        </div>
      ) : null}
    </section>
  );
}
