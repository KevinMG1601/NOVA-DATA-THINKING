import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CashClosing } from '@/types';
import { cashClosingService } from '@/services/cashClosingService';
import { queryKeys } from '@/app/queryClient';
import { formatCOP } from '@/utils/money';
import { useAuth } from '@/context/AuthContext';
import { can } from '@/utils/roles';
import { useToast } from '@/context/ToastContext';

/**
 * Devoluciones del cajero. Son neutras hasta que tesorería decide: las que
 * marca "Afecta" se restan a la venta del sistema y cambian la diferencia.
 */
export function DevolucionesPanel({ cash }: { cash: CashClosing }) {
  const { role } = useAuth();
  const { push } = useToast();
  const client = useQueryClient();
  const devoluciones = cash.devoluciones ?? [];
  const canDecide = can(role ?? undefined, 'tesoreria');

  const [affects, setAffects] = useState<Record<string, boolean | null>>(
    () => Object.fromEntries(devoluciones.map((d) => [d.id, d.affects])),
  );

  const afectan = useMemo(
    () => devoluciones.reduce((sum, d) => sum + (affects[d.id] === true ? d.amount : 0), 0),
    [devoluciones, affects],
  );

  const mutation = useMutation({
    mutationFn: (nextAffects: Record<string, boolean | null>) =>
      cashClosingService.setDevoluciones(cash.id, {
        decisions: devoluciones.map((d) => ({ id: d.id, affects: nextAffects[d.id] ?? null })),
        version: cash.version,
      }),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: queryKeys.cash });
      await client.invalidateQueries({ queryKey: queryKeys.cashDetail(cash.id) });
      push('Devoluciones actualizadas.');
    },
    onError: (err: Error) => push(err.message),
  });

  function decide(id: string, value: boolean) {
    const next = { ...affects, [id]: value };
    setAffects(next);
    mutation.mutate(next);
  }

  if (devoluciones.length === 0) return null;

  return (
    <section className="section-card stack">
      <header className="section-head">
        <div>
          <h2>Devoluciones del cajero</h2>
          <p className="lead">Son informativas. Tesorería marca cuáles afectan: esas se restan a la venta del sistema.</p>
        </div>
      </header>

      <table className="compare-table">
        <thead>
          <tr>
            <th>Motivo</th>
            <th>Monto</th>
            <th>¿Afecta la venta?</th>
          </tr>
        </thead>
        <tbody>
          {devoluciones.map((d) => {
            const state = affects[d.id];
            return (
              <tr key={d.id}>
                <td>{d.reason || '—'}</td>
                <td>{formatCOP(d.amount)}</td>
                <td>
                  {canDecide ? (
                    <span style={{ display: 'inline-flex', gap: 6 }}>
                      <button
                        type="button"
                        className={`btn ${state === true ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => decide(d.id, true)}
                        disabled={mutation.isPending}
                      >Afecta</button>
                      <button
                        type="button"
                        className={`btn ${state === false ? 'btn-primary' : 'btn-secondary'}`}
                        onClick={() => decide(d.id, false)}
                        disabled={mutation.isPending}
                      >No afecta</button>
                    </span>
                  ) : (
                    <span className={`pill ${state === true ? 'danger' : state === false ? 'ok' : ''}`}>
                      {state === true ? 'Afecta' : state === false ? 'No afecta' : 'Pendiente'}
                    </span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {afectan > 0 ? (
        <p className="help">Se restan <strong>{formatCOP(afectan)}</strong> a la venta del sistema para la diferencia.</p>
      ) : (
        <p className="help">Ninguna devolución afecta la venta por ahora.</p>
      )}
    </section>
  );
}
