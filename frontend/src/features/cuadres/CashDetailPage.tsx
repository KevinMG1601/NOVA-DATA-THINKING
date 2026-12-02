import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CASH_ADMIN_CORRECTION, CASH_CANCELLED, CASH_CONFIRMED, CASH_DRAFT, POS_METHODS, type CashClosing } from '@/types';
import { queryKeys } from '@/app/queryClient';
import { cashMutationKeys, invalidateKeys } from '@/app/queryInvalidation';
import { cashClosingService } from '@/services/cashClosingService';
import { expenseService } from '@/services/expenseService';
import { userService } from '@/services/userService';
import { formatCOP } from '@/utils/money';
import { nameOf } from '@/utils/names';
import { hasPermission } from '@/utils/permissions';
import { hasOpenAdminCorrection, inAdminQueue, inCashierCorrection, inTreasuryQueue } from '@/utils/cashStatus';
import { cashierPosReported, compareMethods, methodsTotal, treasuryGeneralReport, treasuryOutcomeCents, treasuryOutcomeHint } from '@/utils/dayCompare';
import { cashierTransferChargeCents, companyTransferAssumeCents, rejectedTransferCents } from '@/utils/transferReview';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { CASH_ROLES } from '@/utils/roles';
import { DevolucionesPanel } from '@/features/cuadres/devoluciones/DevolucionesPanel';
import { EpicoReconcilePanel } from '@/features/cuadres/EpicoReconcilePanel';
import { isCorrectionAnswered, isCorrectionResolved } from '@/utils/correctionFields';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { Modal } from '@/components/Modal';
import { LoadingScreen } from '@/components/LoadingScreen';
import { ErrorState } from '@/components/ErrorState';
import { StatusBadge } from '@/components/StatusBadge';
import { RoleGuard } from '@/components/RoleGuard';
import { DifferenceBox } from '@/components/DifferenceBox';
import { DifferenceBanner } from '@/features/cuadres/diferencia/DifferenceBanner';
import { RejectedTransfersList } from '@/features/cuadres/treasury-review/RejectedTransfersList';
import { LinkedExpenses } from '@/features/cuadres/gastos/LinkedExpenses';
import { CashEvidence, CashTransferGallery } from '@/features/cuadres/evidencias/CashEvidence';
import { AdminReviewForm } from '@/features/cuadres/admin-review/AdminReviewForm';
import { TreasuryReviewForm } from '@/features/cuadres/treasury-review/TreasuryReviewForm';
import { MoneyMethodCards } from '@/components/MoneyMethodCards';
import { DenominationSummary } from '@/components/DenominationSummary';
import { EvidenceGallery } from '@/components/EvidenceGallery';
import { RequestCorrectionModal } from '@/features/cuadres/corrections/RequestCorrectionModal';
import { RespondCorrectionForm } from '@/features/cuadres/corrections/RespondCorrectionForm';
import { CorrectionRequestCard } from '@/features/cuadres/corrections/CorrectionRequestCard';
import { AdminDirectCorrection, CorrectionCompareTable } from '@/features/cuadres/corrections/AdminDirectCorrection';
import { CashFlowStatus } from '@/features/cuadres/CashFlowStatus';
import { arqueoTimeCaption, evidenceForArqueo, orderedArqueos, pieceLabel, segmentGap, type DayView } from '@/utils/dayView';
import { arqueoReconcileTimes, defaultReconcileTimes } from '@/features/cuadres/epicoReconcileRange';

export function CashDetailPage() {
  return (
    <RoleGuard roles={CASH_ROLES}>
      <CashDetail />
    </RoleGuard>
  );
}

function CashDetail() {
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const { role, profile } = useAuth();
  const { branches } = useAuth();
  const mobile = useMediaQuery('(max-width: 860px)');
  const { push } = useToast();
  const queryClient = useQueryClient();
  const cashQuery = useQuery({ queryKey: queryKeys.cashDetail(id), queryFn: () => cashClosingService.get(id), enabled: Boolean(id) });
  const expensesQuery = useQuery({ queryKey: queryKeys.expenses, queryFn: expenseService.list });
  const usersQuery = useQuery({ queryKey: queryKeys.users, queryFn: userService.list });
  const [correctionOpen, setCorrectionOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [revertOpen, setRevertOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [revertReason, setRevertReason] = useState('');
  const [dateOpen, setDateOpen] = useState(false);
  const [valuesOpen, setValuesOpen] = useState(false);
  const [dayView, setDayView] = useState<DayView>('resumen');
  const deleteCash = useMutation({
    mutationFn: () => cashClosingService.deleteDraft(id),
    onSuccess: async () => {
      await invalidateKeys(queryClient, cashMutationKeys(id));
      push('Borrador eliminado.');
      navigate('/app/cuadres');
    },
    onError: (error: Error) => push(error.message),
  });
  const cancelCash = useMutation({
    mutationFn: () => cashClosingService.cancel(id, { reason: cancelReason.trim(), version: cashQuery.data?.version }),
    onSuccess: async () => {
      await invalidateKeys(queryClient, cashMutationKeys(id));
      setCancelOpen(false);
      setCancelReason('');
      push('Cuadre anulado. Su historial se conserva.');
      navigate('/app/cuadres');
    },
    onError: (error: Error) => push(error.message),
  });
  const revertCash = useMutation({
    mutationFn: () => cashClosingService.revertConfirmation(id, { reason: revertReason.trim(), confirm: true, version: cashQuery.data?.version }),
    onSuccess: async () => {
      await invalidateKeys(queryClient, cashMutationKeys(id));
      setRevertOpen(false);
      setRevertReason('');
      push('La confirmación quedó revertida. Tesorería puede revisarlo de nuevo.');
    },
    onError: (error: Error) => push(error.message),
  });
  const remindMutation = useMutation({
    mutationFn: (requestId: string) => cashClosingService.remindCorrection(id, requestId),
    onSuccess: () => {
      push('Recordatorio enviado.');
    },
    onError: (error: Error) => push(error.message),
  });
  const resolveMutation = useMutation({
    mutationFn: (requestId: string) => cashClosingService.resolveCorrection(id, requestId),
    onSuccess: async () => {
      await invalidateKeys(queryClient, cashMutationKeys(id));
      push('Solicitud marcada como resuelta.');
    },
    onError: (error: Error) => push(error.message),
  });

  const cash = cashQuery.data;
  useEffect(() => {
    if (!cash || !profile) return;
    const mine = (cash.corrections || []).find((row) => row.assignee_id === profile.id && row.status === 'Abierta');
    if (mine) void cashClosingService.markCorrectionRead(cash.id, mine.id);
  }, [cash, profile]);

  if (cashQuery.isLoading) return <LoadingScreen message="Cargando cuadre…" />;
  if (cashQuery.isError || !cash) {
    return <ErrorState message={cashQuery.error?.message || 'Cuadre no encontrado.'} actionLabel="Reintentar" onAction={() => void cashQuery.refetch()} />;
  }

  const expensesLoading = expensesQuery.isLoading;
  const usersLoading = usersQuery.isLoading;
  const linkedExpenses = (expensesQuery.data || []).filter((item) => item.cash_id === cash.id);
  const users = usersQuery.data || [];
  const personName = (known: string | null | undefined, id: string | null | undefined) => {
    if (known) return known;
    if (!id) return 'Pendiente';
    if (usersLoading) return '…';
    return nameOf(users, id, '') || 'Pendiente';
  };
  const cashierName = personName(cash.cashier_name, cash.cashier);
  const reviewerName = personName(cash.reviewer_name, cash.reviewer);
  const confirmerName = personName(cash.confirmer_name, cash.confirmed_by);
  const reviewerLabel = reviewerName === 'Pendiente' || reviewerName === '…' ? undefined : reviewerName;
  const showAdmin = inAdminQueue(cash) && hasPermission(role ?? undefined, 'review_reconciliation');
  const showTreasury = inTreasuryQueue(cash) && hasPermission(role ?? undefined, 'confirm_treasury_reconciliation');
  const showCashierFix = inCashierCorrection(cash) && (profile?.id === cash.cashier || role === 'superadmin');
  const adminCorrectionOpen = hasOpenAdminCorrection(cash, role === 'superadmin' ? undefined : profile?.id);
  const showAdminReview = showAdmin && cash.status !== CASH_ADMIN_CORRECTION && !adminCorrectionOpen;
  const confirmed = cash.status === CASH_CONFIRMED;
  const canEditSystemValues = hasPermission(role ?? undefined, 'edit_system_values')
    && cash.status !== CASH_CONFIRMED
    && cash.status !== CASH_CANCELLED;
  const arqueos = orderedArqueos(cash.segments ?? []);
  const canSwitch = role !== 'cajero' && arqueos.length > 0;
  const activeArqueo = arqueos.find((row) => row.id === dayView) ?? null;
  const isolateArqueo = canSwitch && Boolean(activeArqueo);
  const dayFigures = { cash: cash.cash, card: cash.card, transfer: cash.transfer, expenses: cash.expenses, declared: cash.declared, sales: cash.sales, timeLabel: '' };
  const pieceFigures = role === 'cajero' ? arqueos[arqueos.length - 1] : activeArqueo;
  const shown = pieceFigures
    ? { cash: pieceFigures.cash, card: pieceFigures.card, transfer: pieceFigures.transfer, expenses: pieceFigures.expenses, declared: pieceFigures.declared, sales: pieceFigures.sales, timeLabel: pieceFigures.time_label }
    : dayFigures;
  const focusArqueo = role === 'cajero' ? arqueos[arqueos.length - 1] ?? null : activeArqueo;
  const focusIndex = focusArqueo ? Math.max(0, arqueos.findIndex((row) => row.id === focusArqueo.id)) : -1;
  const transferIds = focusArqueo
    ? evidenceForArqueo(
      focusIndex,
      focusArqueo.transfer_evidence,
      arqueos.filter((row) => row.id !== focusArqueo.id).map((row) => row.transfer_evidence),
      cash.transfer_evidence,
    )
    : null;
  const viewCash: CashClosing = focusArqueo ? {
    ...cash,
    notes: focusArqueo.notes || '',
    denominations: (focusArqueo.denominations as CashClosing['denominations']) ?? null,
    evidence: focusArqueo.evidence == null && focusIndex === 0 ? cash.evidence : focusArqueo.evidence ?? null,
    card_evidence: evidenceForArqueo(focusIndex, focusArqueo.card_evidence, arqueos.filter((row) => row.id !== focusArqueo.id).map((row) => row.card_evidence), cash.card_evidence),
    pos_evidence: focusArqueo.pos_evidence == null && focusIndex === 0 ? cash.pos_evidence : focusArqueo.pos_evidence ?? null,
    transfer_evidence: transferIds,
    transfer_reviews: (focusArqueo.transfer_reviews ?? cash.transfer_reviews ?? []).filter((row) => transferIds?.includes(row.evidenceId)),
    notes_evidence: evidenceForArqueo(focusIndex, focusArqueo.notes_evidence, arqueos.filter((row) => row.id !== focusArqueo.id).map((row) => row.notes_evidence), cash.notes_evidence),
    expenses: focusArqueo.expenses,
    created_at: focusArqueo.created_at || cash.created_at,
  } : {
    ...cash,
    notes: arqueos.map((row) => row.notes).filter(Boolean).join('\n') || cash.notes,
    evidence: mergeId(arqueos.map((row) => row.evidence), cash.evidence),
    card_evidence: mergeLists(arqueos.map((row) => row.card_evidence), cash.card_evidence),
    pos_evidence: mergeId(arqueos.map((row) => row.pos_evidence), cash.pos_evidence),
    transfer_evidence: mergeLists(arqueos.map((row) => row.transfer_evidence), cash.transfer_evidence),
    transfer_reviews: arqueos.some((row) => row.transfer_reviews)
      ? arqueos.flatMap((row) => row.transfer_reviews ?? [])
      : cash.transfer_reviews,
    notes_evidence: mergeLists(arqueos.map((row) => row.notes_evidence), cash.notes_evidence),
  };
  const expenses = focusArqueo?.expense_ids
    ? linkedExpenses.filter((item) => focusArqueo.expense_ids?.includes(item.id))
    : !focusArqueo && arqueos.some((row) => row.expense_ids)
      ? linkedExpenses.filter((item) => arqueos.some((row) => row.expense_ids?.includes(item.id)))
      : linkedExpenses;
  const canDirectReviewEdit = role !== 'superadmin'
    && !inCashierCorrection(cash)
    && cash.status !== CASH_CONFIRMED
    && cash.status !== CASH_CANCELLED
    && (
      (role === 'administrador' && inAdminQueue(cash) && hasPermission(role, 'edit_cashier_report'))
      || (role === 'tesoreria' && inTreasuryQueue(cash) && hasPermission(role, 'edit_treasury_values'))
    );
  const rejectedTransfers = (cash.transfer_reviews || []).filter((row) => row.status === 'Rechazada');
  const reported = cashierPosReported(cash);
  const system = cash.treasury_sales || [];
  const comparisons = compareMethods(reported, system, POS_METHODS);
  const reportedTotal = methodsTotal(reported);
  const systemTotal = methodsTotal(system);
  const totalsDiff = systemTotal ? reportedTotal - systemTotal : (cash.calculated_difference ?? cash.difference ?? 0);
  const result = treasuryGeneralReport({
    sales: cash.sales,
    declared: cash.declared,
    differenceCents: totalsDiff,
    rejectedCents: rejectedTransferCents(rejectedTransfers),
    cashierRejectedCents: cashierTransferChargeCents(rejectedTransfers),
  });
  const discountCents = cash.discount_cents || result.generalDiscountCents;
  const companyAssume = companyTransferAssumeCents(rejectedTransfers);
  const correctionCards = (cash.corrections || []).map((row) => {
    const manage = Boolean(profile && (profile.id === row.requester_id || role === 'superadmin'));
    return (
      <CorrectionRequestCard
        key={row.id}
        cash={cash}
        request={row}
        users={users}
        canRemind={manage && !isCorrectionAnswered(row)}
        canResolve={manage && isCorrectionAnswered(row) && !isCorrectionResolved(row.status)}
        reminding={remindMutation.isPending && remindMutation.variables === row.id}
        resolving={resolveMutation.isPending && resolveMutation.variables === row.id}
        onRemind={() => remindMutation.mutate(row.id)}
        onResolve={() => resolveMutation.mutate(row.id)}
      />
    );
  });
  const toolbar = (
    <>
      {role === 'superadmin' && (confirmed || cash.status === CASH_CANCELLED) ? (
        <button type="button" className="btn btn-secondary" onClick={() => setDateOpen(true)}>Cambiar fecha</button>
      ) : null}
      {confirmed && hasPermission(role ?? undefined, 'revert_confirmed_cash') ? (
        <button type="button" className="btn btn-secondary" onClick={() => setRevertOpen(true)}>Revertir confirmación</button>
      ) : null}
      {role === 'superadmin' && cash.status === CASH_DRAFT ? (
        <Link className="btn btn-primary" to={`/app/cuadres/nuevo?borrador=${cash.id}`}>Continuar y enviar</Link>
      ) : null}
      {canEditSystemValues || canDirectReviewEdit ? (
        <button type="button" className="btn btn-secondary" onClick={() => setValuesOpen(true)}>Corregir cuadre</button>
      ) : null}
      {hasPermission(role ?? undefined, 'delete_cashier_cash') && cash.status === CASH_DRAFT ? (
        <button type="button" className="btn btn-danger" onClick={() => setDeleteOpen(true)}>Eliminar borrador</button>
      ) : null}
      {hasPermission(role ?? undefined, 'delete_cashier_cash') && cash.status !== CASH_DRAFT && cash.status !== CASH_CANCELLED && cash.status !== CASH_CONFIRMED ? (
        <button type="button" className="btn btn-danger" onClick={() => setCancelOpen(true)}>Anular cuadre</button>
      ) : null}
    </>
  );
  const reconcileIndex = focusArqueo ? Math.max(0, arqueos.findIndex((row) => row.id === focusArqueo.id)) : -1;
  const reconcileTimes = focusArqueo
    ? arqueoReconcileTimes(reconcileIndex, arqueos.map((row) => row.declared_time || row.time_label))
    : defaultReconcileTimes();
  const reconcileSource = focusArqueo ?? cash;
  const seeReconcile = role === 'tesoreria' || role === 'gerencia';
  return (
    <div className="stack detail-page">
      {mobile ? (
        <div className="heading">
          <div>
            <div className="detail-heading-copy">
              <Link className="detail-back" to="/app/cuadres">
                <svg className="detail-back-icon" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M15.5 4.5 7 12l8.5 7.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
                Volver a cuadres
              </Link>
              <h1>Cuadre</h1>
            </div>
            <p className="heading-meta">
              <span>{nameOf(branches, cash.branch)}</span>
              <span>{cash.date}</span>
              <span>{cash.shift}</span>
              <span>Cajero · {cashierName}</span>
              <span>Administrador · {reviewerName}</span>
              <span>Tesorería · {confirmerName}</span>
              {cash.created_by_admin ? <span>Creado por administrador</span> : null}
              {(cash.admin_correction_count || 0) > 0 ? <span>Cuadre corregido</span> : null}
            </p>
          </div>
          <div className="actions">
            {toolbar}
            <StatusBadge status={cash.status} />
          </div>
        </div>
      ) : null}

      <div className={mobile ? 'detail-body' : 'detail-split'}>
      {mobile ? null : (
        <aside className="detail-rail">
          <h1 className="detail-rail-title">
            <Link className="detail-back" to="/app/cuadres">
              <svg className="detail-back-icon" viewBox="0 0 24 24" aria-hidden="true">
                <path d="M15.5 4.5 7 12l8.5 7.5" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
              Cuadre
            </Link>
          </h1>
          <StatusBadge status={focusArqueo?.status || cash.status} />
          {canSwitch ? (
            <DayViewSwitch
              value={dayView}
              arqueos={arqueos.map((row, index) => ({ id: row.id, label: pieceLabel(index, arqueos.length) }))}
              onChange={setDayView}
            />
          ) : null}
          <CashFlowStatus
            key={focusArqueo?.id ?? 'resumen'}
            cash={cash}
            arqueo={focusArqueo ? {
              label: pieceLabel(Math.max(0, arqueos.findIndex((row) => row.id === focusArqueo.id)), arqueos.length),
              hours: arqueoTimeCaption(Math.max(0, arqueos.findIndex((row) => row.id === focusArqueo.id)), arqueos.map((row) => row.declared_time || row.time_label)),
              status: focusArqueo.status,
              createdAt: focusArqueo.created_at || cash.created_at,
              sales: focusArqueo.sales,
            } : null}
            cashierName={cashierName}
            reviewerName={reviewerName}
            confirmerName={confirmerName}
            branchName={nameOf(branches, cash.branch)}
            pieces={!focusArqueo && arqueos.length ? arqueos.map((row, index) => ({
              label: pieceLabel(index, arqueos.length),
              cashier: nameOf(users, row.cashier || cash.cashier),
              difference: row.difference ?? segmentGap(row.sales, row.declared),
              reviewer: row.sales != null && reviewerLabel ? reviewerLabel : 'Pendiente',
            })) : undefined}
            generalDifference={!focusArqueo && arqueos.length ? cash.difference : null}
          />
          <section className="detail-corrections">
            <p className="block-title">Correcciones</p>
            {correctionCards.length ? correctionCards : <p className="help">No hay solicitudes en este cuadre.</p>}
          </section>
        </aside>
      )}
      <div className="detail-main">
      {mobile && canSwitch ? (
        <DayViewSwitch
          value={dayView}
          arqueos={arqueos.map((row, index) => ({ id: row.id, label: pieceLabel(index, arqueos.length) }))}
          onChange={setDayView}
        />
      ) : null}
      {mobile ? null : <div className="actions detail-toolbar">{toolbar}</div>}
      {seeReconcile && focusArqueo ? (
        <EpicoReconcilePanel
          key={focusArqueo.id}
          title={`Conciliación · ${pieceLabel(reconcileIndex, arqueos.length)}`}
          branchId={cash.branch}
          date={cash.date}
          from={reconcileTimes.from}
          to={reconcileTimes.to}
          exclusiveStart={reconcileIndex > 0}
          declared={{
            efectivo: Number(reconcileSource.cash) + Number(reconcileSource.expenses),
            datafono: Number(reconcileSource.card),
            transferencia: Number(reconcileSource.transfer),
          }}
          expenses={Number(reconcileSource.expenses)}
          cashId={cash.id}
          cashVersion={cash.version}
          canSave={!focusArqueo && (inTreasuryQueue(cash) || cash.status === 'Revisado por administrador')}
        />
      ) : null}
      <DevolucionesPanel cash={cash} />
      <section className="section-card">
        <header className="section-head">
          <span className="section-index">1</span>
          <div>
            <h2>{focusArqueo ? pieceLabel(Math.max(0, arqueos.findIndex((row) => row.id === focusArqueo.id)), arqueos.length) : arqueos.length ? 'Resumen del día' : 'Reporte del cajero'}</h2>
            <p className="lead">{focusArqueo
              ? `${arqueoTimeCaption(Math.max(0, arqueos.findIndex((row) => row.id === focusArqueo.id)), arqueos.map((row) => row.declared_time || row.time_label))}. La jornada es solo una etiqueta.`
              : arqueos.length
                ? 'Suma de los arqueos de este día, con todas sus evidencias. La jornada es solo una etiqueta.'
                : 'Los valores originales se conservan aunque haya correcciones posteriores.'}</p>
          </div>
        </header>
        {shown ? (
        <MoneyMethodCards cash={shown.cash} card={shown.card} transfer={shown.transfer} expenses={shown.expenses} declared={shown.declared} />
        ) : (
          <p className="help">Este arqueo no tiene datos.</p>
        )}
        {shown && mobile ? (
          <>
            <DenominationSummary denominations={viewCash.denominations} />
            {viewCash.notes || arqueos.length || (viewCash.notes_evidence && viewCash.notes_evidence.length) ? (
              <aside className="note-block">
                <small>Observación del cajero</small>
                <CashierNotes arqueos={arqueos} focus={focusArqueo} fallback={viewCash.notes} />
                {viewCash.notes_evidence?.length ? (
                  <EvidenceGallery items={viewCash.notes_evidence.map((id, index) => ({
                    id,
                    label: viewCash.notes_evidence && viewCash.notes_evidence.length > 1 ? `Soporte de notas ${index + 1}` : 'Soporte de notas',
                    at: viewCash.created_at,
                  }))} />
                ) : null}
              </aside>
            ) : null}
          </>
        ) : shown ? (
          <div className="cashier-pair">
            <DenominationSummary denominations={viewCash.denominations} />
            <aside className="note-block">
              <small>Observación del cajero</small>
              <CashierNotes arqueos={arqueos} focus={focusArqueo} fallback={viewCash.notes} />
              {viewCash.notes_evidence?.length ? (
                <EvidenceGallery items={viewCash.notes_evidence.map((id, index) => ({
                  id,
                  label: viewCash.notes_evidence && viewCash.notes_evidence.length > 1 ? `Soporte de notas ${index + 1}` : 'Soporte de notas',
                  at: viewCash.created_at,
                }))} />
              ) : null}
            </aside>
          </div>
        ) : null}
        {expensesLoading ? <p className="help" role="status">Cargando gastos vinculados…</p> : null}
        {!expensesLoading ? (
          <div className="detail-photo-block">
            {mobile ? null : <h3>Gastos</h3>}
            <LinkedExpenses expenses={expenses} historicalCents={viewCash.expenses} />
          </div>
        ) : null}
        {mobile ? (
          <CashEvidence cash={viewCash} cashierName={cashierName} scope="cashier" omitTransfers={showTreasury && !isolateArqueo} />
        ) : (
          <>
            {showTreasury && !isolateArqueo ? null : (
              <div className="detail-photo-block">
                <h3>Transferencias</h3>
                <CashTransferGallery cash={viewCash} cashierName={cashierName} />
              </div>
            )}
            <div className="detail-photo-block">
              <h3>Evidencias</h3>
              <CashEvidence cash={viewCash} cashierName={cashierName} scope="cashier" omitTransfers />
            </div>
          </>
        )}
      </section>

      <CorrectionCompareTable cash={cash} />

      {mobile && correctionCards.length ? (
        <section className="section-card">
          <h2>Solicitudes de corrección</h2>
          {correctionCards}
        </section>
      ) : null}

      {focusArqueo || !arqueos.length ? <section className="section-card">
        <header className="section-head">
          <span className="section-index">2</span>
          <div>
            <h2>Reporte del administrador</h2>
            <p className="lead">{(focusArqueo ? focusArqueo.sales : cash.sales) == null ? 'Las ventas de esta parte aún no han sido revisadas.' : 'Venta y comentario de esta parte del día.'}</p>
          </div>
        </header>
        {(focusArqueo ? focusArqueo.sales : cash.sales) == null ? <p className="help">Pendiente de revisión.</p> : (
          <>
            <div className="detail-grid">
              <div><small>Ventas</small>{formatCOP(focusArqueo ? focusArqueo.sales : cash.sales)}</div>
            </div>
            {(focusArqueo?.review_notes || (!focusArqueo && cash.review_notes)) ? (
              <aside className="note-block">
                <small>Observación del administrador{reviewerLabel ? ` · ${reviewerLabel}` : ''}</small>
                <p>{focusArqueo?.review_notes || cash.review_notes}</p>
              </aside>
            ) : null}
            <CashEvidence cash={focusArqueo?.sales_evidence ? { ...cash, sales_evidence: focusArqueo.sales_evidence } : cash} reviewerName={reviewerLabel} scope="admin" />
          </>
        )}
      </section> : null}

      {showAdminReview && activeArqueo ? (
        <AdminReviewForm key={activeArqueo.id} cash={cash} segment={activeArqueo} onRequestCorrection={() => setCorrectionOpen(true)} />
      ) : null}
      {showAdminReview && !arqueos.length ? <AdminReviewForm cash={cash} onRequestCorrection={() => setCorrectionOpen(true)} /> : null}
      <Modal open={valuesOpen} title="Corregir cuadre" onClose={() => setValuesOpen(false)}>
        {canEditSystemValues ? (
          <AdminDirectCorrection key={`${cash.id}-${cash.version}`} cash={cash} segmentId={activeArqueo?.id} onDone={() => setValuesOpen(false)} />
        ) : null}
        {canDirectReviewEdit ? (
          <AdminDirectCorrection key={`${cash.id}-${cash.version}-revision`} cash={cash} segmentId={activeArqueo?.id} reviewMode onDone={() => setValuesOpen(false)} />
        ) : null}
      </Modal>
      {showCashierFix || adminCorrectionOpen
        ? <RespondCorrectionForm cash={cash} requests={cash.corrections || []} />
        : null}

      {confirmed && !isolateArqueo ? (
        <section className="section-card">
          <header className="section-head">
            <span className="section-index">3</span>
            <div>
              <h2>Resultado</h2>
              <p className="lead">Comparación por categoría, reporte general, transferencias rechazadas y descuento confirmado por Tesorería.</p>
            </div>
          </header>
          <p className="block-title">Comparación por categoría</p>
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
                    <td data-label="Sistema">{formatCOP(row.treasury_cents)}</td>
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
          <p className="block-title">Reporte general</p>
          <div className="kv-list">
            <div className="kv-row"><span>Venta</span><b>{formatCOP(result.sales)}</b></div>
            <div className="kv-row"><span>Reporte cajero</span><b>{formatCOP(result.declared)}</b></div>
            <div className="kv-row"><span>Diferencia venta y reporte cajero</span><b>{formatCOP(result.difference)}</b></div>
            <div className="kv-row"><span>Transferencias rechazadas</span><b>{formatCOP(result.rejectedCents ? -result.rejectedCents : 0)}</b></div>
            <div className="kv-row"><span>Descuento general</span><b>{formatCOP(discountCents)}</b></div>
          </div>
          <RejectedTransfersList cash={cash} />
          {companyAssume ? <p className="help">De las rechazadas, {formatCOP(companyAssume)} las asume la empresa y no entran al descuento del cajero.</p> : null}
          <DifferenceBanner
            cents={treasuryOutcomeCents(result.difference, discountCents)}
            title={result.difference > 0 && !(discountCents > 0) ? 'Resultado' : 'Descuento final'}
            hint={treasuryOutcomeHint(result.difference, discountCents)}
          />
          {cash.treasury_notes ? (
            <aside className="note-block">
              <small>Observación de tesorería</small>
              <p>{cash.treasury_notes}</p>
            </aside>
          ) : null}
          <CashEvidence cash={cash} scope="treasury" />
        </section>
      ) : null}

      {showTreasury && !isolateArqueo ? <TreasuryReviewForm cash={cash} users={users} /> : null}
      <RequestCorrectionModal
        cash={cash}
        origin="admin"
        open={correctionOpen}
        onClose={() => setCorrectionOpen(false)}
        users={users}
        segmentId={activeArqueo?.id}
      />
      <Modal open={dateOpen} title="Cambiar fecha" onClose={() => setDateOpen(false)}>
        <p className="help">Puedes mover la fecha en cualquier estado: borrador, revisión, confirmado o anulado.</p>
        <AdminDirectCorrection key={`${cash.id}-${cash.version}-fecha`} cash={cash} dateOnly onDone={() => setDateOpen(false)} />
      </Modal>
      <Modal open={revertOpen} title="Revertir confirmación" onClose={() => { if (!revertCash.isPending) setRevertOpen(false); }}>
        <p className="help">El cuadre deja de estar confirmado y vuelve a la revisión de tesorería. Los valores se conservan.</p>
        <label className="field">
          Motivo
          <textarea maxLength={500} value={revertReason} onChange={(event) => setRevertReason(event.target.value)} />
        </label>
        <div className="actions">
          <button type="button" className="btn btn-secondary" onClick={() => setRevertOpen(false)} disabled={revertCash.isPending}>Cancelar</button>
          <button type="button" className="btn btn-primary" disabled={revertCash.isPending || !revertReason.trim()} onClick={() => revertCash.mutate()}>
            {revertCash.isPending ? 'Revirtiendo…' : 'Revertir'}
          </button>
        </div>
      </Modal>
      </div>
      </div>
      <Modal open={cancelOpen} title="Anular cuadre" onClose={() => { if (!cancelCash.isPending) setCancelOpen(false); }}>
        <p className="help">El cuadre queda anulado y no se borra: se conservan sus arqueos, solicitudes y correcciones. Los gastos ligados quedan libres para otro cuadre.</p>
        <label className="field">
          Motivo
          <textarea maxLength={500} value={cancelReason} onChange={(event) => setCancelReason(event.target.value)} />
        </label>
        <div className="actions">
          <button type="button" className="btn btn-secondary" onClick={() => setCancelOpen(false)} disabled={cancelCash.isPending}>Volver</button>
          <button type="button" className="btn btn-danger" disabled={cancelCash.isPending || !cancelReason.trim()} onClick={() => cancelCash.mutate()}>
            {cancelCash.isPending ? 'Anulando…' : 'Anular'}
          </button>
        </div>
      </Modal>
      <ConfirmDialog
        open={deleteOpen}
        title="Eliminar borrador"
        message="Se elimina este borrador. Los gastos ligados quedan libres para otro cuadre."
        confirmLabel="Eliminar"
        danger
        busy={deleteCash.isPending}
        onClose={() => setDeleteOpen(false)}
        onConfirm={() => deleteCash.mutate()}
      />
    </div>
  );
}

function CashierNotes({
  arqueos,
  focus,
  fallback,
}: {
  arqueos: Array<{ id: string; notes?: string; time_label: string }>;
  focus: { notes?: string } | null;
  fallback?: string;
}) {
  if (!focus && arqueos.length > 0) {
    return (
      <>
        {arqueos.map((row, index) => (
          <p key={row.id}>
            <strong>{pieceLabel(index, arqueos.length)}{row.time_label ? ` · ${row.time_label}` : ''}</strong>
            <br />
            {row.notes?.trim() ? row.notes : 'Sin observación.'}
          </p>
        ))}
      </>
    );
  }
  return <p>{focus?.notes?.trim() || fallback?.trim() || 'Sin observación.'}</p>;
}

function mergeId(values: Array<string | null | undefined>, fallback: string | null | undefined): string | null {
  const found = values.find((value) => value);
  return found || fallback || null;
}

function mergeLists(groups: Array<string[] | null | undefined>, fallback: string[] | null | undefined): string[] | null {
  if (groups.every((group) => group == null)) return fallback ?? null;
  const ids: string[] = [];
  for (const group of groups) {
    for (const id of group ?? []) {
      if (id && !ids.includes(id)) ids.push(id);
    }
  }
  return ids;
}

function DayViewSwitch({
  value,
  arqueos,
  onChange,
}: {
  value: DayView;
  arqueos: Array<{ id: string; label: string }>;
  onChange: (next: DayView) => void;
}) {
  const items = [...arqueos, { id: 'resumen', label: 'Resumen' }];
  return (
    <div className="day-view" role="tablist" aria-label="Arqueos del día">
      {items.map(({ id, label }) => (
        <button
          key={id}
          type="button"
          role="tab"
          aria-selected={value === id}
          className={`btn ${value === id ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => onChange(id)}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
