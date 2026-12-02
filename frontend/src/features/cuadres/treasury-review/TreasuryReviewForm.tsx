import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { MAX_EVIDENCE_MB, POS_METHODS, type CashClosing } from '@/types';
import { cashClosingService } from '@/services/cashClosingService';
import { queryKeys } from '@/app/queryClient';
import { EvidenceUploader } from '@/components/EvidenceUploader';
import { CurrencyInput } from '@/components/CurrencyInput';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { DifferenceBanner } from '@/features/cuadres/diferencia/DifferenceBanner';
import { TransferReviewList } from '@/features/cuadres/treasury-review/TransferReviewList';
import { RejectedTransfersList } from '@/features/cuadres/treasury-review/RejectedTransfersList';
import { RequestCorrectionModal } from '@/features/cuadres/corrections/RequestCorrectionModal';
import { useToast } from '@/context/ToastContext';
import { DifferenceBox } from '@/components/DifferenceBox';
import { centsFromCOP, formatCOP, parseCOPInput } from '@/utils/money';
import { unansweredCorrections } from '@/utils/cashStatus';
import { cashierPosReported, compareMethods, methodsTotal, treasuryGeneralReport, treasuryOutcomeCents, treasuryOutcomeHint, treasurySumExceedsSales } from '@/utils/dayCompare';
import { cashierTransferChargeCents, companyTransferAssumeCents, rejectedTransferCents, rejectedTransfersNeedCharge } from '@/utils/transferReview';

interface TreasuryReviewFormProps {
  cash: CashClosing;
  users: Array<{ id: string; name: string }>;
}

function pesosToCents(value: string): number {
  return centsFromCOP(parseCOPInput(value) || 0);
}

function initialTreasurySales(cash: CashClosing): Record<string, string> {
  const current = Object.fromEntries((cash.treasury_sales || []).map((row) => [row.name, String(Math.round(row.cents / 100))]));
  return Object.fromEntries(POS_METHODS.map((name) => [name, current[name] ?? '0']));
}

export function TreasuryReviewForm({ cash, users }: TreasuryReviewFormProps) {
  const { push } = useToast();
  const queryClient = useQueryClient();
  const [notes, setNotes] = useState('');
  const [evidence, setEvidence] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [exception, setException] = useState('');
  const [treasurySales, setTreasurySales] = useState<Record<string, string>>(() => initialTreasurySales(cash));
  const pendingTransfers = (cash.transfer_reviews || []).filter((row) => row.status === 'Pendiente' || row.status === 'Requiere aclaración').length;
  const rejectedTransfers = (cash.transfer_reviews || []).filter((row) => row.status === 'Rechazada');
  const rejectedTotal = rejectedTransferCents(rejectedTransfers);
  const missingCharge = rejectedTransfersNeedCharge(rejectedTransfers);
  const reported = useMemo(() => cashierPosReported(cash), [cash]);
  const system = useMemo(
    () => POS_METHODS.map((name) => ({ name, cents: pesosToCents(treasurySales[name] || '0') })),
    [treasurySales],
  );
  const comparisons = useMemo(() => compareMethods(reported, system, POS_METHODS), [reported, system]);
  const reportedTotal = methodsTotal(reported);
  const systemTotal = methodsTotal(system);
  const totalsDiff = reportedTotal - systemTotal;
  const remaining = (cash.sales ?? 0) - systemTotal;
  const overSales = treasurySumExceedsSales(systemTotal, cash.sales);
  const overSalesMessage = 'La suma de efectivo, datáfono y transferencias no puede superar el total de ventas del sistema.';
  const general = treasuryGeneralReport({
    sales: cash.sales,
    declared: cash.declared,
    differenceCents: totalsDiff,
    rejectedCents: rejectedTotal,
    cashierRejectedCents: cashierTransferChargeCents(rejectedTransfers),
  });
  const companyAssume = companyTransferAssumeCents(rejectedTransfers);
  const cashierDiscount = general.generalDiscountCents;
  const openRequests = unansweredCorrections(cash);
  const blocked = overSales
    || openRequests.length > 0
    || (pendingTransfers > 0 && !exception.trim())
    || missingCharge;

  const mutation = useMutation({
    mutationFn: (payload: Parameters<typeof cashClosingService.confirm>[1]) => cashClosingService.confirm(cash.id, payload),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.cash });
      await queryClient.invalidateQueries({ queryKey: queryKeys.cashDetail(cash.id) });
      push('Cuadre confirmado por tesorería.');
      setConfirmOpen(false);
    },
    onError: (err: Error) => { setError(err.message); setConfirmOpen(false); },
  });

  function submitConfirm() {
    if (missingCharge) {
      setError('Hay transferencias rechazadas sin definir si se descuentan al cajero o las asume la empresa.');
      setConfirmOpen(false);
      return;
    }
    if (overSales) {
      setError(overSalesMessage);
      setConfirmOpen(false);
      return;
    }
    mutation.mutate({
      difference_action: 'confirm',
      notes: notes.trim() || 'Confirmado por tesorería.',
      evidence: evidence[0],
      version: cash.version,
      treasury_sales: system,
      transfer_exception_reason: exception || undefined,
    });
  }

  return (
    <div className="section-card stack">
      <header className="section-head">
        <div>
          <h2>Confirmación de tesorería</h2>
          <p className="lead">Confirma las transferencias, compara por categoría y cierra el cuadre con el reporte general.</p>
        </div>
      </header>

      <div className="subsection">
        <header className="section-head">
          <span className="section-index">1</span>
          <div>
            <h3>Confirmar transferencias</h3>
            <p className="lead">Si un comprobante no entró al banco, el rechazo es la decisión definitiva y se adjunta al reporte general.</p>
          </div>
        </header>
        <TransferReviewList cash={cash} />
        {pendingTransfers ? (
          <label className="field">
            Excepción auditada para confirmar con transferencias pendientes
            <textarea value={exception} onChange={(event) => setException(event.target.value)} placeholder="Obligatoria si quedan pendientes." />
          </label>
        ) : null}
        {missingCharge ? <div className="error">Hay transferencias rechazadas sin definir si se descuentan al cajero o las asume la empresa.</div> : null}
      </div>

      <div className="subsection">
        <header className="section-head">
          <span className="section-index">2</span>
          <div>
            <h3>Comparación por categoría</h3>
            <p className="lead">El reporte del cajero no resta las transferencias rechazadas. Escribe lo que marca el sistema en cada medio.</p>
          </div>
        </header>
        <div className="compare-table">
        <div className="table-wrap">
          <table className="data">
            <thead>
              <tr>
                <th>Categoría</th>
                <th>Reporte del cajero</th>
                <th>Venta del sistema</th>
                <th>Diferencia</th>
              </tr>
            </thead>
            <tbody>
              {comparisons.map((row) => (
                <tr key={row.name}>
                  <td data-label="Categoría">{row.name}</td>
                  <td data-label="Reporte">
                    {formatCOP(row.reported_cents)}
                    {row.name === 'Efectivo' ? (
                      <small className="help">Efectivo {formatCOP(cash.cash)} + gastos {formatCOP(cash.expenses)}</small>
                    ) : null}
                  </td>
                  <td data-label="Sistema">
                    <CurrencyInput
                      label=""
                      value={treasurySales[row.name] || '0'}
                      onChange={(event) => setTreasurySales((current) => ({ ...current, [row.name]: event.target.value }))}
                    />
                  </td>
                  <td data-label="Diferencia"><DifferenceBox cents={row.diff_cents} /></td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <td data-label="Categoría">Totales</td>
                <td data-label="Reporte">{formatCOP(reportedTotal)}</td>
                <td data-label="Sistema">{formatCOP(systemTotal)}</td>
                <td data-label="Diferencia"><DifferenceBox cents={totalsDiff} /></td>
              </tr>
            </tfoot>
          </table>
        </div>
        </div>
        <p className="help">Empieza en 0. Escribe lo que marca el sistema; no se sugieren los valores del cajero.</p>
        {overSales ? (
          <div className="error">{overSalesMessage} Ventas del sistema: {formatCOP(cash.sales)}. Suma ingresada: {formatCOP(systemTotal)}.</div>
        ) : (
          <p className="help">Restante por registrar frente a las ventas del sistema: {formatCOP(remaining)}.</p>
        )}
      </div>

      <div className="subsection">
        <header className="section-head">
          <span className="section-index">3</span>
          <div>
            <h3>Reporte general</h3>
            <p className="lead">Venta, reporte del cajero, esa diferencia, las transferencias rechazadas y el descuento general.</p>
          </div>
        </header>
        <div className="kv-list">
          <div className="kv-row"><span>Venta</span><b>{formatCOP(general.sales)}</b></div>
          <div className="kv-row"><span>Reporte cajero</span><b>{formatCOP(general.declared)}</b></div>
          <div className="kv-row"><span>Diferencia venta y reporte cajero</span><b>{formatCOP(general.difference)}</b></div>
          <div className="kv-row"><span>Transferencias rechazadas</span><b>{formatCOP(general.rejectedCents)}</b></div>
          <div className="kv-row"><span>Descuento general</span><b>{formatCOP(general.generalDiscountCents)}</b></div>
        </div>
        <RejectedTransfersList cash={cash} />
        {companyAssume ? <p className="help">De las rechazadas, {formatCOP(companyAssume)} las asume la empresa y no entran al descuento del cajero.</p> : null}
        <DifferenceBanner
          cents={treasuryOutcomeCents(general.difference, cashierDiscount)}
          title={general.difference > 0 && !(cashierDiscount > 0) ? 'Resultado' : 'Descuento final'}
          hint={treasuryOutcomeHint(general.difference, cashierDiscount)}
        />
        <p className="help">El descuento general suma el faltante de la diferencia (si lo hay) más las transferencias rechazadas a cargo del cajero.</p>
      </div>

      <div className="subsection">
        <header className="section-head">
          <span className="section-index">4</span>
          <div>
            <h3>Notas o evidencias</h3>
            <p className="lead">Puedes dejar una observación o un soporte. No son obligatorios.</p>
          </div>
        </header>
        <label className="field">
          Observación de tesorería
          <textarea maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} />
        </label>
        <EvidenceUploader
          label="Evidencia de tesorería"
          dropzone
          branch={cash.branch}
          onChange={setEvidence}
          help={`Opcional · ${MAX_EVIDENCE_MB} MB`}
        />
      </div>

      <div className="subsection">
        <header className="section-head">
          <span className="section-index">5</span>
          <div>
            <h3>Confirmar cuadre</h3>
            <p className="lead">Cierra el cuadre con la diferencia y el descuento general.</p>
          </div>
        </header>
        {openRequests.length ? <div className="error">Hay solicitudes de corrección abiertas. No se puede confirmar.</div> : null}
        {error ? <div className="error">{error}</div> : null}
        <div className="actions">
          <button type="button" className="btn btn-secondary" onClick={() => setCorrectionOpen(true)}>Solicitar corrección</button>
          <button type="button" className="btn btn-primary" disabled={blocked} onClick={() => { setError(''); setConfirmOpen(true); }}>Confirmar cuadre</button>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Confirmar cuadre"
        message="Las transferencias rechazadas quedan como decisión definitiva. La diferencia venta vs reporte cajero y el descuento general quedan como resultado oficial."
        confirmLabel="Confirmar y cerrar cuadre"
        busy={mutation.isPending}
        onClose={() => setConfirmOpen(false)}
        onConfirm={submitConfirm}
      />
      <RequestCorrectionModal cash={cash} origin="treasury" open={correctionOpen} onClose={() => setCorrectionOpen(false)} users={users} />
    </div>
  );
}
