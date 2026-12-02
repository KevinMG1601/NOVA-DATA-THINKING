import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MAX_EVIDENCE_MB, EXPENSE_SHIFTS, type ExpenseShift } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { invalidateKeys, expenseMutationKeys } from '@/app/queryInvalidation';
import { expenseService } from '@/services/expenseService';
import { todayBogota } from '@/utils/dates';
import { DateInput } from '@/components/DateInput';
import { CurrencyInput } from '@/components/CurrencyInput';
import { EvidenceUploader } from '@/components/EvidenceUploader';
import { RoleGuard } from '@/components/RoleGuard';
import { EXPENSE_CREATE_ROLES } from '@/utils/routeAccess';

interface ExpenseFormValues {
  branch: string;
  date: string;
  shift: ExpenseShift;
  amount: string;
  reason: string;
  merchant: string;
}

interface ExpenseFormProps {
  embedded?: boolean;
  locked?: boolean;
  cashId?: string;
  defaults?: Partial<ExpenseFormValues>;
  onSaved?: () => void;
  onCancel?: () => void;
}

export function ExpenseCreatePage() {
  return (
    <RoleGuard roles={EXPENSE_CREATE_ROLES}>
      <ExpenseForm />
    </RoleGuard>
  );
}

export function ExpenseForm({ embedded, locked, cashId, defaults, onSaved, onCancel }: ExpenseFormProps) {
  const { branches } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const [evidence, setEvidence] = useState<string[]>([]);
  const { register, handleSubmit, watch } = useForm<ExpenseFormValues>({
    defaultValues: {
      branch: defaults?.branch || branches[0]?.id || '',
      date: defaults?.date || todayBogota(),
      shift: defaults?.shift && EXPENSE_SHIFTS.includes(defaults.shift) ? defaults.shift : 'Mañana',
      amount: '',
      reason: '',
      merchant: '',
    },
  });
  const branch = watch('branch');
  const mutation = useMutation({
    mutationFn: (values: ExpenseFormValues) => {
      if (!evidence[0]) throw new Error('Adjunta la foto del gasto.');
      return expenseService.create({
        ...values,
        evidence: evidence[0],
        cash_id: cashId,
      });
    },
    onSuccess: async () => {
      await invalidateKeys(queryClient, expenseMutationKeys());
      push('Gasto guardado.');
      if (onSaved) onSaved();
      else navigate('/app/gastos');
    },
    onError: (err: Error) => setError(err.message),
  });

  return (
    <form className={embedded ? 'stack' : 'section-card stack'} onSubmit={handleSubmit((values) => { setError(''); mutation.mutate(values); })}>
      {embedded ? null : <h1>Registrar gasto</h1>}
      <div className="form-grid">
        {locked ? (
          <>
            <input type="hidden" {...register('branch', { required: true })} />
            <input type="hidden" {...register('date', { required: true })} />
            <input type="hidden" {...register('shift')} />
          </>
        ) : branches.length > 1 ? (
          <label className="field">Sede
            <select required {...register('branch', { required: true })}>
              {branches.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </label>
        ) : (
          <input type="hidden" {...register('branch', { required: true })} />
        )}
        {locked ? null : <DateInput className="full" label="Fecha del gasto" required {...register('date', { required: true })} />}
        {/* La jornada ya no existe: el gasto se asocia al arqueo al que pertenece (al enviarlo). */}
        {locked ? null : <input type="hidden" {...register('shift')} />}
        <CurrencyInput label="Valor (COP)" required {...register('amount', { required: true })} />
        <label className="field full">¿Por qué se realizó el gasto?<input required maxLength={1000} {...register('reason', { required: true })} /></label>
        <label className="field full">¿Dónde se compró?<input required maxLength={200} {...register('merchant', { required: true })} /></label>
      </div>
      <EvidenceUploader
        label="Foto de evidencia del gasto"
        required
        dropzone
        branch={branch}
        capture
        accept="image/png,image/jpeg"
        onChange={setEvidence}
        help={`JPG o PNG, máximo ${MAX_EVIDENCE_MB} MB.`}
      />
      {error ? <div className="error">{error}</div> : null}
      <div className="actions">
        <button type="button" className="btn btn-secondary" onClick={() => (onCancel ? onCancel() : navigate('/app/gastos'))}>Cancelar</button>
        <button className="btn btn-primary" disabled={mutation.isPending}>Guardar gasto</button>
      </div>
    </form>
  );
}
