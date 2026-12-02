import { useEffect, useState, type FormEvent } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { queryKeys } from '@/app/queryClient';
import { BrandLoader } from '@/components/BrandLoader';
import { ErrorState } from '@/components/ErrorState';
import { useToast } from '@/context/ToastContext';
import { settingsService } from '@/services/settingsService';
import { CASH_PHOTO_LIMIT_CEILING, DEFAULT_CASH_PHOTO_LIMITS, type CashPhotoLimits } from '@/types';

function toInput(value: number): string {
  return String(value);
}

export function CashPhotoLimitsSection() {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const query = useQuery({
    queryKey: queryKeys.cashPhotoLimits,
    queryFn: settingsService.cashPhotoLimits,
  });
  const [transfer, setTransfer] = useState(toInput(DEFAULT_CASH_PHOTO_LIMITS.transfer));
  const [card, setCard] = useState(toInput(DEFAULT_CASH_PHOTO_LIMITS.card));
  const [notes, setNotes] = useState(toInput(DEFAULT_CASH_PHOTO_LIMITS.notes));

  useEffect(() => {
    if (!query.data) return;
    setTransfer(toInput(query.data.transfer));
    setCard(toInput(query.data.card));
    setNotes(toInput(query.data.notes));
  }, [query.data]);

  const save = useMutation({
    mutationFn: (payload: CashPhotoLimits) => settingsService.saveCashPhotoLimits(payload),
    onSuccess: async (saved) => {
      queryClient.setQueryData(queryKeys.cashPhotoLimits, saved);
      push('Límites de evidencias guardados.');
    },
  });

  function submit(event: FormEvent) {
    event.preventDefault();
    save.mutate({
      transfer: Number(transfer),
      card: Number(card),
      notes: Number(notes),
    });
  }

  if (query.isLoading) return <BrandLoader message="Leyendo límites…" />;
  if (query.isError) {
    return (
      <ErrorState
        message={query.error instanceof Error ? query.error.message : 'No se pudieron leer los límites.'}
        actionLabel="Reintentar"
        onAction={() => void query.refetch()}
      />
    );
  }

  return (
    <section className="section-card stack">
      <div>
        <h2>Límites de evidencias del cuadre</h2>
        <p className="help">Aplica a todos los cuadres nuevos, borradores y correcciones. No borra fotos ya guardadas.</p>
      </div>
      <form className="stack" onSubmit={submit}>
        <label className="field">
          Transferencias
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={CASH_PHOTO_LIMIT_CEILING.transfer}
            value={transfer}
            onChange={(event) => setTransfer(event.target.value)}
            required
          />
          <small>Entre 1 y {CASH_PHOTO_LIMIT_CEILING.transfer}</small>
        </label>
        <label className="field">
          Datáfono
          <input
            type="number"
            inputMode="numeric"
            min={1}
            max={CASH_PHOTO_LIMIT_CEILING.card}
            value={card}
            onChange={(event) => setCard(event.target.value)}
            required
          />
          <small>Entre 1 y {CASH_PHOTO_LIMIT_CEILING.card}</small>
        </label>
        <label className="field">
          Soportes de notas
          <input
            type="number"
            inputMode="numeric"
            min={0}
            max={CASH_PHOTO_LIMIT_CEILING.notes}
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            required
          />
          <small>Entre 0 y {CASH_PHOTO_LIMIT_CEILING.notes}. Cero oculta los soportes opcionales.</small>
        </label>
        {save.isError ? <div className="error">{save.error instanceof Error ? save.error.message : 'No se pudo guardar.'}</div> : null}
        <div className="actions">
          <button type="submit" className="btn btn-primary" disabled={save.isPending}>
            {save.isPending ? 'Guardando…' : 'Guardar límites'}
          </button>
        </div>
      </form>
    </section>
  );
}
