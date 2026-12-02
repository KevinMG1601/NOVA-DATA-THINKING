import { useForm } from 'react-hook-form';
import { CurrencyInput } from '@/components/CurrencyInput';

interface CorrectionForm {
  real_difference: string;
  correction_reason: string;
  notes: string;
}

interface CorrectionModalProps {
  onCancel: () => void;
  onSubmit: (values: CorrectionForm) => void;
  busy: boolean;
}

export function CorrectionModal({ onCancel, onSubmit, busy }: CorrectionModalProps) {
  const { register, handleSubmit } = useForm<CorrectionForm>({
    defaultValues: { real_difference: '', correction_reason: '', notes: '' },
  });
  return (
    <form className="stack" onSubmit={handleSubmit(onSubmit)}>
      <p className="help">La diferencia calculada se conserva. Aquí registras la diferencia real confirmada.</p>
      <CurrencyInput
        label="Diferencia real (COP)"
        required
        allowNegative
        placeholder="−90.000 faltante · 5.000 sobrante"
        {...register('real_difference', { required: true })}
      />
      <label className="field">
        Motivo de la corrección
        <textarea required maxLength={1000} {...register('correction_reason', { required: true })} />
      </label>
      <label className="field">
        Observación
        <textarea required maxLength={1000} {...register('notes', { required: true })} />
      </label>
      <p className="help">Adjunta soporte en la pantalla principal si corresponde (descuento o autorización).</p>
      <div className="actions">
        <button type="button" className="btn btn-secondary" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn btn-primary" disabled={busy}>Guardar diferencia real</button>
      </div>
    </form>
  );
}
