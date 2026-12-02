import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Employee, LowReport } from '@/types';
import { lowReportService } from '@/services/lowReportService';
import { invalidateKeys, lossMutationKeys } from '@/app/queryInvalidation';
import { ResponsiblePicker } from '@/features/bajas/responsables/ResponsiblePicker';
import { useToast } from '@/context/ToastContext';

interface ReviewFormProps {
  report: LowReport;
  employees: Employee[];
}

export function ReviewForm({ report, employees }: ReviewFormProps) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [status, setStatus] = useState<'Aprobada' | 'Rechazada'>('Aprobada');
  const [notes, setNotes] = useState('');
  const [responsibles, setResponsibles] = useState<string[]>(report.responsibles);
  const [extraNames, setExtraNames] = useState<string[]>([]);
  const [error, setError] = useState('');
  const mutation = useMutation({
    mutationFn: () => lowReportService.review(report.id, { status, notes, responsibles, new_responsibles: extraNames }),
    onSuccess: async () => {
      await invalidateKeys(queryClient, lossMutationKeys(report.id));
      push('Decisión de la baja guardada.');
    },
    onError: (err: Error) => setError(err.message),
  });

  return (
    <form className="section-card stack" onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}>
      <h2>Revisión</h2>
      <p className="lead">Puedes corregir responsables antes de confirmar. Aprobar no aplica un descuento.</p>
      <ResponsiblePicker
        branch={report.branch}
        employees={employees}
        value={responsibles}
        extraNames={extraNames}
        onChange={setResponsibles}
        onExtraNames={setExtraNames}
        totalCents={report.total_cents}
      />
      <label className="field">
        Decisión
        <select value={status} onChange={(event) => setStatus(event.target.value as 'Aprobada' | 'Rechazada')}>
          <option value="Aprobada">Aprobar baja</option>
          <option value="Rechazada">Rechazar baja</option>
        </select>
      </label>
      <label className="field">
        Motivo de la decisión
        <textarea required maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </label>
      {error ? <div className="error">{error}</div> : null}
      <div className="actions">
        <button className="btn btn-primary" type="submit" disabled={mutation.isPending}>Confirmar decisión de la baja</button>
      </div>
    </form>
  );
}
