import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { type CashClosing, type CashDaySegment, ALL_DAY_SHIFT } from '@/types';
import { cashClosingService } from '@/services/cashClosingService';
import { epicoService, type EpicoReconcile, type EpicoVenta, type ArqueoSalesParams } from '@/services/epicoService';
import { queryKeys } from '@/app/queryClient';
import { centsFromCOP, formatCOP, parseCOPInput } from '@/utils/money';
import { EvidenceUploader } from '@/components/EvidenceUploader';
import { CurrencyInput } from '@/components/CurrencyInput';
import { DifferenceBanner } from '@/features/cuadres/diferencia/DifferenceBanner';
import { CashEvidence } from '@/features/cuadres/evidencias/CashEvidence';
import { adminSalesLocked, unansweredCorrections } from '@/utils/cashStatus';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { franjaLabel } from '@/features/cuadres/epicoReconcileRange';

interface AdminReviewFormProps {
  cash: CashClosing;
  segment?: CashDaySegment;
  onRequestCorrection?: () => void;
}

function copFromCents(cents: number): string {
  return String(Math.round(cents / 100));
}

/**
 * Arma los parámetros de la ventana de Epico a partir de los ARQUEOS (ya no de
 * la jornada): un arqueo único que cierra el día usa la ventana de todo el día
 * (apertura → cierre nocturno). El cierre, si hubo arqueo 1, va de la hora
 * final de ese arqueo hasta las 02:00 del día siguiente.
 */
function epicoParams(cash: CashClosing, segment?: CashDaySegment): ArqueoSalesParams {
  if (segment) {
    const segs = cash.segments ?? [];
    const arqueoUnico = segs.length <= 1 && segment.kind === 'cierre';
    if (arqueoUnico) {
      return { branch: cash.branch, date: cash.date, allDay: true, sequence: 1 };
    }
    const prev = segs
      .filter((s) => s.sequence < segment.sequence)
      .sort((a, b) => b.sequence - a.sequence)[0];
    return {
      branch: cash.branch,
      date: cash.date,
      allDay: false,
      sequence: segment.sequence,
      declaredClose: segment.declared_time ?? segment.time_label ?? null,
      prevClose: prev ? (prev.declared_time ?? prev.time_label ?? null) : null,
      sendTime: segment.time_label ?? null,
    };
  }
  // Cuadre legacy sin arqueos: se apoya en el shift histórico.
  return {
    branch: cash.branch,
    date: cash.date,
    allDay: cash.shift === ALL_DAY_SHIFT,
    sequence: cash.shift === 'Noche' ? 2 : 1,
    declaredClose: null,
    prevClose: null,
    sendTime: null,
  };
}

export function AdminReviewForm({ cash, segment, onRequestCorrection }: AdminReviewFormProps) {
  const { role } = useAuth();
  const locked = segment ? segment.sales != null : adminSalesLocked(cash, role ?? undefined);
  const blocked = unansweredCorrections(cash).length > 0;
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [total, setTotal] = useState(locked ? copFromCents((segment?.sales ?? cash.sales) || 0) : '');
  const [notes, setNotes] = useState(cash.review_notes || '');
  const [evidence, setEvidence] = useState<string[]>([]);
  const [error, setError] = useState('');
  const salesCents = locked ? (segment?.sales ?? cash.sales) || 0 : centsFromCOP(parseCOPInput(total) || 0);
  const declared = segment?.declared ?? cash.declared;
  const dayReady = !segment || (Boolean(cash.day_closed_at) && (cash.segments ?? []).every((row) => row.sales != null));

  const mutation = useMutation({
    mutationFn: () => cashClosingService.review(cash.id, locked ? {
      sales_mode: 'total',
      notes: cash.review_notes || 'Revisión reenviada a tesorería.',
      version: cash.version,
      segment_id: segment?.id,
    } : {
      sales_mode: 'total',
      sales: total,
      notes,
      evidence: evidence[0],
      version: cash.version,
      segment_id: segment?.id,
    }),
    onSuccess: async (saved) => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.cash });
      await queryClient.invalidateQueries({ queryKey: queryKeys.cashDetail(cash.id) });
      const sentToTreasury = saved.status === 'Revisado por administrador';
      push(segment && !locked
        ? (sentToTreasury ? 'Venta guardada. El día pasó a Tesorería.' : 'Venta del arqueo guardada.')
        : locked ? 'Revisión reenviada a tesorería.' : 'Revisión enviada a tesorería.');
    },
    onError: (err: Error) => setError(err.message),
  });

  const [epico, setEpico] = useState<EpicoReconcile | null>(null);
  const autoTried = useRef(false);
  const lastWasManual = useRef(false);
  const pull = useMutation({
    mutationFn: () => epicoService.arqueoSales(epicoParams(cash, segment)),
    onSuccess: (r) => { setEpico(r); setTotal(copFromCents(r.resumen.total_cents)); setError(''); },
    // En la carga automática no mostramos error (p. ej. sede sin configurar); solo en la manual.
    onError: (err: Error) => { if (lastWasManual.current) setError(err.message); },
  });
  function pullManual() { lastWasManual.current = true; setError(''); pull.mutate(); }

  // Al abrir la revisión, trae la venta de Epico sola (una vez).
  useEffect(() => {
    if (locked || autoTried.current) return;
    autoTried.current = true;
    lastWasManual.current = false;
    pull.mutate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [locked]);

  if (locked) {
    return (
      <div className="section-card stack">
        <header className="section-head">
          <div>
            <h2>Ventas enviadas</h2>
            <p className="lead">Después de enviarlas no se pueden editar. Solo Tesorería puede pedir una corrección de la venta del POS o de la evidencia.</p>
          </div>
        </header>
        <div className="detail-grid">
          <div><small>Total reportado</small>{formatCOP(declared)}</div>
          <div><small>Ventas</small>{formatCOP(salesCents)}</div>
        </div>
        <DifferenceBanner cents={declared - salesCents} />
        {cash.review_notes ? (
          <aside className="note-block">
            <small>Observación enviada</small>
            <p>{cash.review_notes}</p>
          </aside>
        ) : null}
        <CashEvidence cash={cash} scope="admin" />
        {error ? <div className="error">{error}</div> : null}
        <div className="actions">
          {onRequestCorrection ? (
            <button type="button" className="btn btn-secondary" onClick={onRequestCorrection}>Solicitar corrección al cajero</button>
          ) : null}
          {dayReady ? (
            <button
              type="button"
              className="btn btn-primary"
              disabled={mutation.isPending || blocked}
              onClick={() => { setError(''); mutation.mutate(); }}
            >
              Enviar a Tesorería
            </button>
          ) : null}
        </div>
        {dayReady ? null : (
          <p className="help">{cash.day_closed_at ? 'Falta la venta del otro arqueo.' : 'El día sigue abierto: falta el cierre de caja del cajero.'}</p>
        )}
        {blocked ? <p className="help">Hay una corrección abierta. Espérala antes de enviar a Tesorería.</p> : null}
      </div>
    );
  }

  return (
    <form className="section-card stack" onSubmit={(event) => { event.preventDefault(); setError(''); mutation.mutate(); }}>
      <header className="section-head">
        <div>
          <h2>Ventas</h2>
          <p className="lead">La venta la trae Epico; revísala y, solo si el punto quedó desactualizado (caída de luz/internet), corrígela.</p>
        </div>
      </header>

      <div className="section-card stack" style={{ background: 'var(--surface-2, #f7f7f7)' }}>
        <div className="kv-row">
          <strong>Venta real de Epico</strong>
          <button type="button" className="btn btn-secondary" onClick={pullManual} disabled={pull.isPending}>
            {pull.isPending ? 'Trayendo…' : epico ? 'Actualizar' : 'Traer de Epico'}
          </button>
        </div>
        {epico ? (
          <>
            <div className="detail-grid">
              <div><small>Efectivo</small><strong>{formatCOP(epico.resumen.efectivo_cents)}</strong></div>
              <div><small>Datáfono</small><strong>{formatCOP(epico.resumen.datafono_cents)}</strong></div>
              <div><small>Transferencia</small><strong>{formatCOP(epico.resumen.transferencia_cents)}</strong></div>
              <div><small>Total Epico</small><strong>{formatCOP(epico.resumen.total_cents)}</strong></div>
            </div>
            <p className="help">{epico.resumen.count} ventas · franja {franjaLabel(epico.desde, epico.hasta)}.</p>
          </>
        ) : pull.isPending ? (
          <p className="help">Trayendo la venta de Epico…</p>
        ) : (
          <p className="help">No se pudo traer sola. Pulsa «Traer de Epico» o revisa que la sede esté configurada en Integración Epico.</p>
        )}
      </div>

      {epico ? <AnuladasEpico ventas={epico.ventas ?? []} /> : null}

      <CurrencyInput label="Venta del POS (COP) — editable solo si Epico quedó desactualizado" required value={total} onChange={(event) => setTotal(event.target.value)} />
      <div className="detail-grid">
        <div><small>Total reportado</small>{formatCOP(declared)}</div>
        <div><small>Ventas</small>{formatCOP(salesCents)}</div>
      </div>
      <DifferenceBanner cents={declared - salesCents} />
      <label className="field">
        Observación de revisión
        <textarea required maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} />
      </label>
      <EvidenceUploader
        label="Evidencia de venta del sistema"
        branch={cash.branch}
        capture
        dropzone
        onChange={setEvidence}
      />
      {error ? <div className="error">{error}</div> : null}
      <div className="actions">
        {onRequestCorrection ? (
          <button type="button" className="btn btn-secondary" onClick={onRequestCorrection}>Solicitar corrección al cajero</button>
        ) : null}
        <button className="btn btn-primary" type="submit" disabled={mutation.isPending || blocked}>
          {segment ? 'Guardar venta' : 'Enviar a Tesorería'}
        </button>
      </div>
    </form>
  );
}

/** Facturas anuladas y notas crédito de la franja: informativo, no cuentan en el total. */
function AnuladasEpico({ ventas }: { ventas: EpicoVenta[] }) {
  const anuladas = ventas.filter((v) => v.anulada);
  if (anuladas.length === 0) {
    return <p className="help">✓ Sin facturas anuladas en esta franja.</p>;
  }
  return (
    <section className="section-card stack" style={{ borderLeft: '3px solid var(--warn, #c77)' }}>
      <strong>Facturas anuladas en esta franja ({anuladas.length})</strong>
      <p className="help">No cuentan en el total de ventas. Revísalas contra lo que reportó el cajero.</p>
      <table className="compare-table">
        <thead>
          <tr><th>Factura</th><th>Tipo</th><th>Monto</th><th>Hora</th></tr>
        </thead>
        <tbody>
          {anuladas.map((v) => (
            <tr key={v.sale_id}>
              <td>{v.factura || '—'}</td>
              <td><span className="pill">{v.tipo === 'nota_credito' ? 'Nota crédito' : 'Anulada'}</span></td>
              <td>{formatCOP(Math.abs(v.total_cents))}</td>
              <td>{v.fecha ? new Date(v.fecha).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' }) : '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}
