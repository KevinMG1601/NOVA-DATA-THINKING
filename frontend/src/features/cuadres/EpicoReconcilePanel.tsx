import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { DifferenceBox } from '@/components/DifferenceBox';
import { DifferenceBanner } from '@/features/cuadres/diferencia/DifferenceBanner';
import { epicoService, type EpicoReconcile } from '@/services/epicoService';
import { cashClosingService } from '@/services/cashClosingService';
import { queryKeys } from '@/app/queryClient';
import { useToast } from '@/context/ToastContext';
import { centsFromCOP, formatCOP, formatCOPGrouped, parseCOPInput, rawCOPFromInput } from '@/utils/money';
import { franjaLabel, reconcileInterval } from '@/features/cuadres/epicoReconcileRange';

/**
 * Conciliación con Epico. En un arqueo muestra solo esa franja.
 * En el resumen muestra el día completo y es la única que se guarda.
 */

interface Props {
  title: string;
  branchId: string;
  date: string;
  from: string;
  to: string;
  exclusiveStart?: boolean;
  declared: { efectivo: number; datafono: number; transferencia: number };
  expenses?: number;
  cashId: string;
  cashVersion: number;
  canSave: boolean;
}

function copFromCents(cents: number): string {
  return String(Math.round(cents / 100));
}

export function EpicoReconcilePanel({ title, branchId, date, from: initialFrom, to: initialTo, exclusiveStart = false, declared, expenses = 0, cashId, cashVersion, canSave }: Props) {
  const { push } = useToast();
  const client = useQueryClient();
  const [from, setFrom] = useState(initialFrom);
  const [to, setTo] = useState(initialTo);
  const crossesMidnight = to < from;

  const [edit, setEdit] = useState<{ efectivo: string; datafono: string; transferencia: string } | null>(null);

  const consulta = useMutation<EpicoReconcile>({
    mutationFn: () => {
      const window = reconcileInterval(date, from, to, exclusiveStart);
      return epicoService.reconcile(branchId, window.from, window.to);
    },
    onSuccess: (data) => {
      setEdit({
        efectivo: copFromCents(data.resumen.efectivo_cents),
        datafono: copFromCents(data.resumen.datafono_cents),
        transferencia: copFromCents(data.resumen.transferencia_cents),
      });
    },
  });

  // Carga automática al abrir (una vez).
  const autoTried = useRef(false);
  useEffect(() => {
    if (autoTried.current) return;
    autoTried.current = true;
    consulta.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const guardar = useMutation({
    mutationFn: () => cashClosingService.saveTreasurySales(cashId, {
      treasury_sales: [
        { name: 'Efectivo', cents: centsFromCOP(parseCOPInput(edit?.efectivo ?? '0') || 0) },
        { name: 'Datáfono', cents: centsFromCOP(parseCOPInput(edit?.datafono ?? '0') || 0) },
        { name: 'Transferencia', cents: centsFromCOP(parseCOPInput(edit?.transferencia ?? '0') || 0) },
      ],
      version: cashVersion,
    }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: queryKeys.cashDetail(cashId) });
      push('Venta real guardada.');
    },
    onError: (err: Error) => push(err.message),
  });

  const real = consulta.data?.resumen;
  const anuladas = (consulta.data?.ventas ?? []).filter((v) => v.anulada);
  const realCents = {
    efectivo: edit ? centsFromCOP(parseCOPInput(edit.efectivo) || 0) : real?.efectivo_cents ?? 0,
    datafono: edit ? centsFromCOP(parseCOPInput(edit.datafono) || 0) : real?.datafono_cents ?? 0,
    transferencia: edit ? centsFromCOP(parseCOPInput(edit.transferencia) || 0) : real?.transferencia_cents ?? 0,
  };

  const realTotal = realCents.efectivo + realCents.datafono + realCents.transferencia;
  const declaradoTotal = declared.efectivo + declared.datafono + declared.transferencia;

  return (
    <section className="section-card stack epico-reconcile">
      <div className="kv-row">
        <h2>{title}</h2>
        <button type="button" className="btn btn-secondary" onClick={() => consulta.mutate()} disabled={consulta.isPending}>
          {consulta.isPending ? 'Trayendo…' : 'Actualizar'}
        </button>
      </div>
      <p className="help">{canSave
        ? 'Esta es la conciliación del día. Es la que se guarda.'
        : 'Venta real de Epico en la franja de este arqueo, para contrastar con lo declarado.'}</p>

      {canSave ? (
        <>
          <div className="epico-times">
            <label className="field">
              Desde
              <input type="time" value={from} onChange={(e) => setFrom(e.target.value)} />
            </label>
            <label className="field">
              Hasta
              <input type="time" value={to} onChange={(e) => setTo(e.target.value)} />
            </label>
          </div>
          {crossesMidnight ? <p className="help">Hasta las {to} del día siguiente.</p> : null}
        </>
      ) : null}

      {consulta.isError ? (
        <p className="field-error">{consulta.error instanceof Error ? consulta.error.message : 'No se pudo consultar Epico.'}</p>
      ) : consulta.isPending && !real ? (
        <p className="help">Trayendo la venta de Epico…</p>
      ) : null}

      {real ? (
        <>
          <DifferenceBanner
            cents={declaradoTotal - realTotal}
            title="Resultado de la conciliación"
            hint="Declarado, con gastos, menos la venta de Epico."
          />
          <div className="epico-compare">
            <table>
              <thead>
                <tr>
                  <th scope="col">Método</th>
                  <th className="num" scope="col">Declarado</th>
                  <th className="num" scope="col">Epico</th>
                  <th className="num" scope="col">Diferencia</th>
                </tr>
              </thead>
              <tbody>
                <CompareRow label="Efectivo" declarado={declared.efectivo} real={realCents.efectivo}
                  note={expenses > 0 ? `Incluye gastos ${formatCOP(expenses)}` : undefined}
                  editValue={edit?.efectivo} canEdit={canSave} onEdit={(v) => setEdit((p) => p && { ...p, efectivo: v })} />
                <CompareRow label="Datáfono" declarado={declared.datafono} real={realCents.datafono}
                  editValue={edit?.datafono} canEdit={canSave} onEdit={(v) => setEdit((p) => p && { ...p, datafono: v })} />
                <CompareRow label="Transferencia" declarado={declared.transferencia} real={realCents.transferencia}
                  editValue={edit?.transferencia} canEdit={canSave} onEdit={(v) => setEdit((p) => p && { ...p, transferencia: v })} />
              </tbody>
              <tfoot>
                <CompareRow label="Total" declarado={declaradoTotal} real={realTotal} />
              </tfoot>
            </table>
          </div>
        </>
      ) : null}

      {real ? (
        <p className="help">{real.count} ventas en Epico para esta franja ({franjaLabel(consulta.data?.desde, consulta.data?.hasta)}).</p>
      ) : null}

      {anuladas.length > 0 ? (
        <div className="stack">
          <strong>Notas crédito y anuladas ({anuladas.length})</strong>
          <p className="help">No cuentan en el total de Epico.</p>
          <div className="epico-compare">
            <table>
              <thead><tr><th>Factura</th><th>Tipo</th><th className="num">Monto</th></tr></thead>
              <tbody>
                {anuladas.map((v) => (
                  <tr key={v.sale_id}>
                    <td>{v.factura || '—'}</td>
                    <td>{v.tipo === 'nota_credito' ? 'Nota crédito' : 'Anulada'}</td>
                    <td className="num">{formatCOP(Math.abs(v.total_cents))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : real ? (
        <p className="help">✓ Sin notas crédito ni anuladas en la franja.</p>
      ) : null}

      {canSave && real ? (
        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={() => guardar.mutate()} disabled={guardar.isPending || !edit}>
            {guardar.isPending ? 'Guardando…' : 'Guardar venta real'}
          </button>
        </div>
      ) : null}
    </section>
  );
}

function CompareRow({ label, declarado, real, note, editValue, canEdit, onEdit }: {
  label: string; declarado: number; real: number; note?: string;
  editValue?: string; canEdit?: boolean; onEdit?: (value: string) => void;
}) {
  return (
    <tr>
      <th scope="row">{label}</th>
      <td className="num" data-label="Declarado">
        {formatCOP(declarado)}
        {note ? <small className="help">{note}</small> : null}
      </td>
      <td className="num" data-label="Epico">
        {canEdit && onEdit ? (
          <input
            className="epico-amount"
            type="text"
            inputMode="numeric"
            value={formatCOPGrouped(editValue ?? '')}
            onChange={(e) => onEdit(rawCOPFromInput(e.target.value))}
            aria-label={`Venta real de ${label} (COP)`}
          />
        ) : formatCOP(real)}
      </td>
      <td className="num" data-label="Diferencia"><DifferenceBox cents={declarado - real} /></td>
    </tr>
  );
}
