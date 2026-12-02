import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { queryKeys } from '@/app/queryClient';
import { invalidateKeys, lossMutationKeys } from '@/app/queryInvalidation';
import { catalogService } from '@/services/userService';
import { lowReportService } from '@/services/lowReportService';
import { todayBogota } from '@/utils/dates';
import { DateInput } from '@/components/DateInput';
import { EvidenceUploader } from '@/components/EvidenceUploader';
import { RoleGuard } from '@/components/RoleGuard';
import { LOSS_CREATE_ROLES } from '@/utils/routeAccess';
import { ProductPicker } from '@/features/bajas/productos/ProductPicker';
import { ResponsiblePicker } from '@/features/bajas/responsables/ResponsiblePicker';

export function LowCreatePage() {
  return (
    <RoleGuard roles={LOSS_CREATE_ROLES}>
      <LowCreateForm />
    </RoleGuard>
  );
}

function LowCreateForm() {
  const { branches, activeBranchId } = useAuth();
  const { push } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { data: products = [] } = useQuery({ queryKey: queryKeys.products, queryFn: catalogService.products });
  const { data: employees = [] } = useQuery({ queryKey: queryKeys.employees, queryFn: catalogService.employees });
  const active = products.filter((item) => item.active);
  const defaultBranch = branches.length === 1 ? (branches[0]?.id ?? '') : (activeBranchId || branches[0]?.id || '');
  const [branch, setBranch] = useState(defaultBranch);
  const [date, setDate] = useState(todayBogota());
  const [product, setProduct] = useState('');
  const [productName, setProductName] = useState('');
  const [unit, setUnit] = useState<'kg' | 'unidad'>('unidad');
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const [responsibles, setResponsibles] = useState<string[]>([]);
  const [extraNames, setExtraNames] = useState<string[]>([]);
  const [evidence, setEvidence] = useState<string[]>([]);
  const [error, setError] = useState('');
  const selected = active.find((item) => item.id === product);
  const unitPrice = unit === 'kg' ? selected?.price_kg_cents : selected?.price_unit_cents;
  const estimate = unitPrice && Number(quantity) ? Math.round(unitPrice * Number(quantity)) : 0;

  const mutation = useMutation({
    mutationFn: () => {
      if (!evidence[0]) throw new Error('La evidencia es obligatoria.');
      if (!responsibles.length && !extraNames.length) throw new Error('Selecciona al menos un responsable.');
      if (!product && !productName.trim()) throw new Error('Elige un producto o escribe el nombre.');
      return lowReportService.create({
        branch,
        date,
        product,
        product_name: productName.trim() || undefined,
        unit,
        quantity,
        reason,
        responsibles,
        new_responsibles: extraNames,
        evidence: evidence[0],
      });
    },
    onSuccess: async () => {
      await invalidateKeys(queryClient, lossMutationKeys());
      push('Baja enviada a la ingeniera.');
      navigate('/app/bajas');
    },
    onError: (err: Error) => setError(err.message),
  });

  return (
    <form className="stack" onSubmit={(event) => { event.preventDefault(); setError(''); mutation.mutate(); }}>
      <div className="heading">
        <div>
          <h1>Reportar una baja</h1>
          <p>El reporte conserva el precio vigente. Aprobar no descuenta nómina.</p>
        </div>
      </div>
      <section className="section-card">
        <h2>Creación</h2>
        <div className="form-grid">
          {branches.length > 1 ? (
            <label className="field">
              Sede
              <select value={branch} onChange={(event) => { setBranch(event.target.value); setResponsibles([]); setExtraNames([]); }}>
                {branches.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
              </select>
            </label>
          ) : null}
          <DateInput className="full" label="Fecha del incidente" required value={date} onChange={(event) => setDate(event.target.value)} />
          <ProductPicker
            products={active}
            productId={product}
            customName={productName}
            unit={unit}
            quantity={quantity}
            onProduct={setProduct}
            onCustomName={setProductName}
            onUnit={setUnit}
            onQuantity={setQuantity}
          />
        </div>
      </section>
      <section className="section-card">
        <h2>Responsables</h2>
        <ResponsiblePicker
          branch={branch}
          employees={employees}
          value={responsibles}
          extraNames={extraNames}
          onChange={setResponsibles}
          onExtraNames={setExtraNames}
          totalCents={estimate}
        />
      </section>
      <section className="section-card">
        <h2>Evidencia y descripción</h2>
        <label className="field">
          ¿Qué ocurrió?
          <textarea required maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} />
        </label>
        <EvidenceUploader label="Evidencia" required dropzone branch={branch} capture onChange={setEvidence} />
        {error ? <div className="error">{error}</div> : null}
        <div className="actions">
          <button type="button" className="btn btn-secondary" onClick={() => navigate('/app/bajas')}>Cancelar</button>
          <button className="btn btn-primary" type="submit" disabled={mutation.isPending}>Enviar baja a la ingeniera</button>
        </div>
      </section>
    </form>
  );
}
