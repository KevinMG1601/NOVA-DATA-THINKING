import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { LowReport } from '@/types';
import { lowReportService } from '@/services/lowReportService';
import { invalidateKeys, lossMutationKeys } from '@/app/queryInvalidation';
import { EvidenceUploader } from '@/components/EvidenceUploader';
import { useToast } from '@/context/ToastContext';

interface AuthorizeFormProps {
  report: LowReport;
}

export function AuthorizeForm({ report }: AuthorizeFormProps) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [reference, setReference] = useState('');
  const [evidence, setEvidence] = useState<string[]>([]);
  const [error, setError] = useState('');
  const mutation = useMutation({
    mutationFn: () => {
      if (!evidence[0]) throw new Error('Adjunta el soporte de autorización.');
      return lowReportService.authorize(report.id, { reference, evidence: evidence[0] });
    },
    onSuccess: async () => {
      await invalidateKeys(queryClient, lossMutationKeys(report.id));
      push('Autorización registrada. No se ejecutó ningún descuento.');
    },
    onError: (err: Error) => setError(err.message),
  });

  return (
    <form className="section-card stack" onSubmit={(event) => { event.preventDefault(); mutation.mutate(); }}>
      <h2>Autorización de nómina</h2>
      <p className="lead">Este paso no descuenta dinero ni envía información a un sistema de nómina.</p>
      <label className="field">
        Referencia de autorización
        <input required maxLength={1000} value={reference} onChange={(event) => setReference(event.target.value)} />
      </label>
      <EvidenceUploader label="Soporte de autorización" required dropzone branch={report.branch} onChange={setEvidence} />
      {error ? <div className="error">{error}</div> : null}
      <div className="actions">
        <button className="btn btn-primary" type="submit" disabled={mutation.isPending}>Autorizar descuento para nómina</button>
      </div>
    </form>
  );
}
