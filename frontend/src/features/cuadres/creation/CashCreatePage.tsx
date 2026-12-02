import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ALL_DAY_SHIFT, DENOMINATIONS, EXPENSE_SHIFTS, MAX_EVIDENCE_MB, type ExpenseShift, type Shift } from '@/types';
import { useAuth } from '@/context/AuthContext';
import { queryKeys } from '@/app/queryClient';
import { cashClosingService } from '@/services/cashClosingService';
import { expenseService } from '@/services/expenseService';
import { centsFromCOP, formatCOP, parseCOPInput } from '@/utils/money';
import { businessDayBogota } from '@/utils/dates';
import { CurrencyInput } from '@/components/CurrencyInput';
import { EvidenceUploader } from '@/components/EvidenceUploader';
import { TransferCapture } from '@/features/cuadres/creation/TransferCapture';
import { transferItemsFromDraft, transferItemsTotalCOP, type TransferCaptureItem } from '@/features/cuadres/creation/transferItems';
import { DenominationCounter, denominationTotalCOP } from '@/features/cuadres/creation/DenominationCounter';
import { LinkedExpenses } from '@/features/cuadres/gastos/LinkedExpenses';
import { RoleGuard } from '@/components/RoleGuard';
import { CASH_CREATE_ROLES } from '@/utils/routeAccess';
import { Modal } from '@/components/Modal';
import { ConfirmDialog } from '@/components/ConfirmDialog';
import { ExpenseForm } from '@/features/gastos/ExpenseForm';
import { MoneyMethodCards } from '@/components/MoneyMethodCards';
import { useCashPhotoLimits } from '@/hooks/useCashPhotoLimits';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { cashShiftConflict } from '@/utils/shifts';
import { expenseAttachNote } from '@/features/cuadres/creation/expenseAttach';
import { nameOf } from '@/utils/names';
import { cashResponsibleOptions, hasPermission } from '@/utils/permissions';
import { clearLocalDraft, readLocalDraft } from '@/utils/cashDraftStorage';
import { userService } from '@/services/userService';
import { useCashDraft } from './useCashDraft';
import { useCashValidation } from './useCashValidation';
import { useCashSubmission } from './useCashSubmission';

interface CashForm {
  branch: string;
  date: string;
  shift: Shift;
  card: string;
  notes: string;
}

const STEPS = [
  { id: 'cash', title: 'Efectivo' },
  { id: 'card', title: 'Datáfono' },
  { id: 'transfer', title: 'Transferencias' },
  { id: 'pos', title: 'Tirilla POS' },
  { id: 'expenses', title: 'Gastos' },
  { id: 'devoluciones', title: 'Devoluciones' },
  { id: 'review', title: 'Resumen' },
] as const;

function cuadreDateFace(iso: string): { day: string; monthYear: string } {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return { day: iso || '—', monthYear: '' };
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const probe = new Date(Date.UTC(year, month - 1, day));
  const valid = probe.getUTCFullYear() === year && probe.getUTCMonth() === month - 1 && probe.getUTCDate() === day;
  if (!valid) return { day: iso, monthYear: '' };
  const atNoonBogota = new Date(Date.UTC(year, month - 1, day, 17, 0, 0));
  const monthName = new Intl.DateTimeFormat('es-CO', {
    month: 'long',
    timeZone: 'America/Bogota',
  }).format(atNoonBogota);
  const titled = monthName.charAt(0).toLocaleUpperCase('es-CO') + monthName.slice(1);
  return { day: String(day), monthYear: `${titled} de ${year}` };
}

export function CashCreatePage() {
  return (
    <RoleGuard roles={CASH_CREATE_ROLES}>
      <CashCreateForm />
    </RoleGuard>
  );
}

function CashCreateForm() {
  const { branches, profile, activeBranchId, role } = useAuth();
  const limits = useCashPhotoLimits();
  const navigate = useNavigate();
  const mobile = useMediaQuery('(max-width: 860px)');
  const [searchParams] = useSearchParams();
  const requestedDraft = searchParams.get('borrador') || '';
  const local = profile && !requestedDraft ? readLocalDraft(profile.id) : null;

  const [step, setStep] = useState(local?.step ?? 0);
  const [error, setError] = useState('');
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [timeLabel, setTimeLabel] = useState('');
  const [closeDay, setCloseDay] = useState(false);
  const [sentId, setSentId] = useState<string | null>(null);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [cancelBusy, setCancelBusy] = useState(false);
  const [expenseToDelete, setExpenseToDelete] = useState<string | null>(null);
  const [focusDraftId, setFocusDraftId] = useState<string | undefined>(requestedDraft || undefined);
  const [cashier, setCashier] = useState(local?.cashier ?? profile?.id ?? '');
  const [creationReason, setCreationReason] = useState(local?.creation_reason ?? '');
  const [evidence, setEvidence] = useState<string[]>(local?.evidence ?? []);
  const [transferItems, setTransferItems] = useState<TransferCaptureItem[]>(() => transferItemsFromDraft(local?.transfers ?? [], local?.transferItems));
  const [posEvidence, setPosEvidence] = useState<string[]>(local?.posEvidence ?? []);
  const [notesEvidence, setNotesEvidence] = useState<string[]>(local?.notesEvidence ?? []);
  const [devoluciones, setDevoluciones] = useState<Array<{ id: string; amount: string; reason: string }>>([]);
  const [denoms, setDenoms] = useState<Record<string, number>>(
    local?.denoms ?? Object.fromEntries(DENOMINATIONS.map((value) => [String(value), 0])),
  );

  const asAdmin = hasPermission(role ?? undefined, 'create_reconciliation_as_admin') && role !== 'cajero';
  const canPickDate = role === 'superadmin';
  const defaultBranch = branches.length === 1 ? (branches[0]?.id ?? '') : (activeBranchId || branches[0]?.id || '');

  const { register, handleSubmit, watch, setValue } = useForm<CashForm>({
    defaultValues: {
      branch: local?.branch || defaultBranch,
      date: businessDayBogota(),
      // Jornada eliminada del flujo: el cuadre cubre todo el día. La ventana de Epico se define por arqueo.
      shift: ALL_DAY_SHIFT,
      card: local?.card || '0',
      notes: local?.notes || '',
    },
  });

  const values = watch();

  useEffect(() => {
    if (values.branch || !defaultBranch) return;
    setValue('branch', defaultBranch);
  }, [values.branch, defaultBranch, setValue]);
  const cashierId = asAdmin ? cashier : (profile?.id ?? '');
  const queryClient = useQueryClient();
  const { data: expenses = [] } = useQuery({ queryKey: queryKeys.expenses, queryFn: expenseService.list });
  const removeExpense = useMutation({
    mutationFn: (id: string) => expenseService.remove(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: queryKeys.expenses });
      setExpenseToDelete(null);
    },
    onError: (err: Error) => setError(err.message),
  });
  const { data: cashRows = [] } = useQuery({ queryKey: queryKeys.cash, queryFn: () => cashClosingService.list() });
  const { data: ownDrafts = [] } = useQuery({ queryKey: queryKeys.cashDrafts, queryFn: cashClosingService.listOwnDrafts });
  const { data: users = [] } = useQuery({ queryKey: queryKeys.users, queryFn: userService.list, enabled: asAdmin });

  const responsibleOptions = useMemo(
    () => cashResponsibleOptions(users, values.branch, profile),
    [users, values.branch, profile],
  );
  useEffect(() => {
    if (!asAdmin || !profile?.id || !responsibleOptions.length) return;
    const chosen = responsibleOptions.some((user) => user.id === cashier);
    if (!chosen) setCashier(profile.id);
  }, [asAdmin, profile?.id, cashier, responsibleOptions]);

  const sameDay = cashRows.filter((row) => row.cashier === cashierId && row.branch === values.branch && row.date === values.date && row.status !== 'Borrador');
  const dayRow = sameDay.find((row) => row.closing_kind === 'day');
  const closingDay = Boolean(dayRow);
  const attachNames = useMemo(() => ({
    branch: (id: string) => nameOf(branches, id),
    cashier: (id: string) => nameOf(users, id),
  }), [branches, users]);
  const cuadreTarget = useMemo(() => ({
    branch: values.branch,
    date: values.date,
    shift: values.shift,
    cashierId,
    closingDay,
    anyCashier: role === 'superadmin',
  }), [values.branch, values.date, values.shift, cashierId, closingDay, role]);
  const openExpenses = useMemo(() => expenses.filter((item) => !item.cash_id), [expenses]);
  const matched = useMemo(
    () => openExpenses.filter((item) => !expenseAttachNote(item, cuadreTarget, attachNames)),
    [openExpenses, cuadreTarget, attachNames],
  );
  const blockedExpenses = useMemo(
    () => openExpenses.filter((item) => Boolean(expenseAttachNote(item, cuadreTarget, attachNames))),
    [openExpenses, cuadreTarget, attachNames],
  );
  // Gastos que el cajero decide adjuntar a ESTE arqueo (por defecto todos; puede desmarcar).
  const [excludedExpenses, setExcludedExpenses] = useState<Set<string>>(() => new Set());
  const selectedExpenses = useMemo(() => matched.filter((item) => !excludedExpenses.has(item.id)), [matched, excludedExpenses]);
  const selectedExpenseIds = useMemo(() => new Set(selectedExpenses.map((item) => item.id)), [selectedExpenses]);
  const dayArqueos = [...(dayRow?.segments ?? [])].sort((left, right) => left.sequence - right.sequence);
  const firstArqueo = dayArqueos[0];
  const dayClosed = Boolean(dayRow?.day_closed_at) || (dayRow?.segments?.length ?? 0) >= 2;
  const duplicate = dayRow
    ? dayClosed
    : Boolean(cashShiftConflict(sameDay.map((row) => row.shift), values.shift));

  const cashCOP = denominationTotalCOP(denoms);
  const cardCOP = parseCOPInput(values.card) || 0;
  const transferCOP = transferItemsTotalCOP(transferItems);
  const transferValue = String(transferCOP);
  const expensesCents = selectedExpenses.reduce((sum, item) => sum + item.amount_cents, 0);
  const declaredCents = centsFromCOP(cashCOP) + centsFromCOP(cardCOP) + centsFromCOP(transferCOP) + expensesCents;

  const draftContext = useMemo(() => ({
    draftId: requestedDraft || local?.id || '',
    branch: values.branch,
    date: values.date,
    shift: values.shift,
    cashier,
    creationReason,
    card: values.card,
    transfer: transferValue,
    notes: values.notes,
    notesEvidence,
    denoms,
    evidence,
    transfers: transferItems.map((item) => item.id),
    transferItems,
    posEvidence,
    asAdmin,
  }), [requestedDraft, local?.id, values.branch, values.date, values.shift, cashier, creationReason, values.card, transferValue, values.notes, notesEvidence, denoms, evidence, transferItems, posEvidence, asAdmin]);

  const handleRestoreDraft = useCallback((draft: {
    id: string;
    branch: string;
    date: string;
    shift: string;
    card: string;
    notes: string;
    cashier: string;
    creationReason: string;
    evidence: string[];
    transfers: string[];
    transferItems?: TransferCaptureItem[];
    posEvidence: string[];
    notesEvidence?: string[];
    denoms: Record<string, number>;
  }) => {
    if (draft.branch) setValue('branch', draft.branch);
    setValue('date', canPickDate && draft.date ? draft.date : businessDayBogota());
    setValue('shift', ALL_DAY_SHIFT);
    setValue('card', draft.card);
    setValue('notes', draft.notes);
    setCashier(draft.cashier);
    setCreationReason(draft.creationReason);
    setEvidence(draft.evidence);
    setTransferItems(transferItemsFromDraft(draft.transfers, draft.transferItems));
    setPosEvidence(draft.posEvidence);
    setNotesEvidence(draft.notesEvidence ?? []);
    if (Object.keys(draft.denoms).length > 0) setDenoms(draft.denoms);
  }, [setValue]);

  const { draftId, draftState, saveLocalDraft, markSubmitted, discardDraft } = useCashDraft(
    draftContext,
    ownDrafts,
    {
      userId: profile?.id,
      asAdmin,
      role: role ?? undefined,
      focusDraftId,
      onRestoreDraft: focusDraftId || !local ? handleRestoreDraft : undefined,
      dayId: dayRow?.id,
    },
  );

  useEffect(() => {
    if (!profile) return;
    saveLocalDraft({
      id: draftId,
      branch: values.branch,
      date: canPickDate ? values.date : businessDayBogota(),
      shift: values.shift,
      cashier,
      creation_reason: creationReason,
      card: values.card,
      transfer: transferValue,
      notes: values.notes,
      denoms,
      evidence,
      transfers: transferItems.map((item) => item.id),
      transferItems,
      posEvidence,
      notesEvidence,
      step,
    });
  }, [profile, draftId, values.branch, values.date, values.shift, cashier, creationReason, values.card, transferValue, values.notes, denoms, evidence, transferItems, posEvidence, notesEvidence, step, saveLocalDraft]);

  const { validateStep, findBlockingValidation } = useCashValidation({
    duplicate,
    shift: values.shift,
    evidence,
    transferItems,
    posEvidence,
  });

  const { submit, isPending } = useCashSubmission({
    userId: profile?.id,
    onSubmitStart: markSubmitted,
    onSent: (cashId) => {
      setConfirmOpen(false);
      setSentId(cashId);
    },
    onError: (message) => {
      setConfirmOpen(false);
      setError(message);
    },
  });

  const lastStep = STEPS.length - 1;

  function goTo(next: number) {
    setError('');
    setConfirmOpen(false);
    setStep(next);
    window.scrollTo(0, 0);
  }

  function goNext() {
    const message = validateStep(step);
    if (message) {
      setError(message);
      return;
    }
    goTo(Math.min(lastStep, step + 1));
  }

  function leaveToList() {
    navigate('/app/cuadres');
  }

  async function confirmDiscard() {
    setCancelBusy(true);
    try {
      await discardDraft();
      if (profile) clearLocalDraft(profile.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el borrador.');
    } finally {
      setCancelBusy(false);
      setCancelOpen(false);
      navigate('/app/cuadres');
    }
  }

  async function removeListedDraft(id: string) {
    if (id === focusDraftId || id === draftId) {
      setCancelOpen(true);
      return;
    }
    try {
      await cashClosingService.deleteDraft(id);
      await queryClient.invalidateQueries({ queryKey: queryKeys.cashDrafts });
      await queryClient.invalidateQueries({ queryKey: queryKeys.cash });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo eliminar el borrador.');
    }
  }

  function requestSend() {
    if (mobile && step !== lastStep) return;
    const blocking = findBlockingValidation();
    if (blocking) {
      setError(blocking);
      return;
    }
    if (!(firstArqueo || closeDay) && !timeLabel) {
      setError('Declara la hora de cierre del arqueo.');
      if (mobile) setStep(0);
      return;
    }
    if (timeLabel && !/^\d{2}:\d{2}$/.test(timeLabel)) {
      setError('La hora declarada debe tener formato HH:mm.');
      return;
    }
    setError('');
    setConfirmOpen(true);
  }

  function handleConfirmSubmit() {
    setError('');
    const blocking = findBlockingValidation();
    if (blocking) {
      setError(blocking);
      if (mobile) {
        if (blocking.includes('cuadre')) setStep(0);
        else if (blocking.includes('datáfono')) setStep(1);
        else if (blocking.includes('transferencias')) setStep(2);
        else setStep(3);
      }
      return;
    }
    submit({
      branch: values.branch,
      date: canPickDate ? values.date : businessDayBogota(),
      shift: values.shift,
      cashCOP: denominationTotalCOP(denoms),
      card: values.card,
      transfer: transferValue,
      notes: values.notes,
      notesEvidence,
      evidence,
      transfers: transferItems.map((item) => item.id),
      transferItems,
      posEvidence,
      denoms,
      cashier,
      creationReason,
      asAdmin,
      draftId,
      devoluciones,
      expenseIds: selectedExpenses.map((item) => item.id),
      tramo: firstArqueo || closeDay ? 'cierre' : 'arqueo',
      timeLabel: timeLabel || undefined,
    });
  }

  const dateFace = cuadreDateFace(values.date);

  const jornadaFields = (
    <div className="jornada-layout">
      <time className="jornada-date" dateTime={/^\d{4}-\d{2}-\d{2}$/.test(values.date) ? values.date : undefined}>
        <span className="sr-only">Fecha del cuadre. </span>
        <strong className="jornada-date-day">{dateFace.day}</strong>
        {dateFace.monthYear ? <span className="jornada-date-month">{dateFace.monthYear}</span> : null}
        <small className="help">Hasta las 6:00 a. m. el cuadre queda en el día anterior.</small>
      </time>
      <div className="jornada-fields">
        {branches.length > 1 ? (
          <label className="field">
            Sede
            <select required {...register('branch', { required: true })}>
              {branches.map((branch) => <option key={branch.id} value={branch.id}>{branch.name}</option>)}
            </select>
          </label>
        ) : (
          <input type="hidden" {...register('branch', { required: true })} />
        )}
        {canPickDate ? (
          <label className="field">
            Fecha del cuadre
            <input type="date" {...register('date', { required: true })} />
            <small className="help">Como administrador del sistema puedes crear el cuadre para otra fecha.</small>
          </label>
        ) : (
          <input type="hidden" {...register('date', { required: true })} />
        )}
        <input type="hidden" {...register('shift')} />
        <label className="field">
          {firstArqueo || closeDay ? 'Hora de cierre (opcional)' : 'Hora de cierre'}
          <input type="time" required={!(firstArqueo || closeDay)} value={timeLabel} onChange={(event) => setTimeLabel(event.target.value)} />
          <small className="help">
            {firstArqueo || closeDay
              ? 'El sistema guarda la hora real al enviar. Esta queda como la que tú declaras.'
              : 'A qué hora cerraste este arqueo. La venta de Epico se trae desde la apertura hasta esta hora.'}
          </small>
        </label>
        {firstArqueo ? (
          <p className="help">Este es el cierre de caja del día. El anterior quedó a las {firstArqueo.time_label}. La hora real la toma el sistema al enviar.</p>
        ) : (
          <label className="check-row">
            <input type="checkbox" checked={closeDay} onChange={(event) => setCloseDay(event.target.checked)} />
            <span>
              Cerrar el día con este arqueo
              <small className="help">Márcalo si hoy no habrá un segundo arqueo. Después de enviarlo no podrás agregar otro.</small>
            </span>
          </label>
        )}
        {asAdmin ? (
          <>
            <label className="field">
              Cajero o responsable
              <select required value={cashier} onChange={(event) => setCashier(event.target.value)}>
                <option value="">Selecciona</option>
                {responsibleOptions.map((user) => (
                  <option key={user.id} value={user.id}>
                    {user.id === profile?.id ? `${user.name} (tú)` : user.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              Motivo (opcional)
              <input value={creationReason} onChange={(event) => setCreationReason(event.target.value)} />
            </label>
            <p className="help">Se etiquetará como creado por administrador, no como si lo hubiera enviado el cajero.</p>
          </>
        ) : null}
        {values.shift === ALL_DAY_SHIFT ? (
          <p className="help">Todo el día toma los gastos de mañana y de noche. Solo puedes usarlo si aún no hay un cuadre creado ese día.</p>
        ) : null}
        {duplicate ? <div className="error">{dayRow ? 'El día ya fue cerrado.' : 'Ya tienes un cuadre creado para esta sede y fecha.'}</div> : null}
      </div>
    </div>
  );

  const expenseBlock = (
    <div className="expense-attach">
      <div className="panel-head">
        <h3>Gastos del día · {formatCOP(expensesCents)}</h3>
        <button type="button" className="btn btn-secondary" onClick={() => setExpenseOpen(true)}>Registrar gasto</button>
      </div>
      <p className="lead">{role === 'superadmin'
        ? 'Marca los de esta sede y esta fecha, aunque sean de otro cajero. Los marcados se adjuntan al enviar.'
        : 'Marca los de esta sede, esta fecha y este cajero. Los marcados se adjuntan al enviar.'}</p>
      {matched.length ? (
        <LinkedExpenses
          expenses={matched}
          selectedIds={selectedExpenseIds}
          onToggle={(expense) => setExcludedExpenses((prev) => {
            const next = new Set(prev);
            if (next.has(expense.id)) next.delete(expense.id); else next.add(expense.id);
            return next;
          })}
          onDelete={role === 'cajero' ? (expense) => setExpenseToDelete(expense.id) : undefined}
        />
      ) : (
        <p className="help">{blockedExpenses.length ? 'Ningún gasto creado coincide con esta sede, esta fecha y este cajero.' : 'No hay gastos registrados.'}</p>
      )}
      {blockedExpenses.length ? (
        <div className="stack">
          <h3>No entran en este cuadre</h3>
          <LinkedExpenses
            expenses={blockedExpenses}
            note={(expense) => expenseAttachNote(expense, cuadreTarget, attachNames) ?? undefined}
          />
        </div>
      ) : null}
    </div>
  );

  return (
    <>
      <form
        className={`stack cash-create ${mobile ? 'wizard' : ''}`}
        onSubmit={(event) => {
          event.preventDefault();
          requestSend();
        }}
      >
        <div className="heading">
          <div>
            <h1>{mobile ? STEPS[step]?.title : 'Nuevo cuadre'}</h1>
            <p>{mobile ? `${step + 1} de ${STEPS.length}` : 'Efectivo de ventas (sin base) + datáfono + transferencias + tirilla POS + gastos ya registrados.'}</p>
            <small>{draftState === 'saving' ? 'Guardando…' : draftState === 'saved' ? 'Borrador guardado.' : draftState === 'error' ? 'Error al guardar el borrador.' : ''}</small>
            {asAdmin && cashier && cashier !== profile?.id ? (
              <p className="help">
                {role === 'superadmin'
                  ? `Borrador del cajero ${nameOf(users, cashier)}.`
                  : `Este borrador es tuyo. El cajero asignado es ${nameOf(users, cashier)}.`}
              </p>
            ) : null}
            {(role === 'superadmin' ? ownDrafts.length > 0 : !local && ownDrafts.length > 1) ? (
              <div className="actions">
                {ownDrafts.map((row) => (
                  <span key={row.id} className="actions">
                    <button
                      type="button"
                      className={row.id === (focusDraftId || draftId) ? 'btn btn-primary' : 'btn btn-secondary'}
                      onClick={() => setFocusDraftId(row.id)}
                    >
                      Continuar {row.date} · {row.shift}{role === 'superadmin' || (asAdmin && row.cashier !== profile?.id) ? ` · ${nameOf(users, row.cashier)}` : ''}
                    </button>
                    {role === 'superadmin' ? (
                      <button type="button" className="btn btn-ghost" onClick={() => void removeListedDraft(row.id)}>
                        Eliminar
                      </button>
                    ) : null}
                  </span>
                ))}
              </div>
            ) : null}
          </div>
          <button type="button" className="btn btn-secondary" onClick={leaveToList}>Cancelar</button>
        </div>

        {mobile ? (
          <div className="wizard-bar" aria-hidden="true">
            <span style={{ width: `${((step + 1) / STEPS.length) * 100}%` }} />
          </div>
        ) : null}

        <section className="section-card" hidden={mobile && step !== 0}>
          <h2>{mobile ? '¿Cuánto efectivo hay?' : 'Información y efectivo'}</h2>
          <p className="lead">{mobile ? 'Cuenta billetes y monedas. La sede y la hora van primero.' : 'Sede, fecha y hora de cierre. Cuenta el efectivo con billetes y monedas.'}</p>
          {jornadaFields}
          <DenominationCounter values={denoms} onChange={setDenoms} />
        </section>

        <section className="section-card" hidden={mobile && step !== 1}>
          <h2>Datáfono</h2>
          <p className="lead">Escribe el valor del cierre y sube hasta {limits.card} fotos del datáfono.</p>
          <CurrencyInput className="field-lg" label="Datáfono (COP)" required {...register('card', { required: true })} value={values.card} />
          <EvidenceUploader
            label="Cierre datáfono"
            required
            dropzone
            branch={values.branch}
            capture
            multiple
            maxFiles={limits.card}
            accept="image/png,image/jpeg"
            value={evidence}
            onChange={setEvidence}
            help={`Obligatoria. Hasta ${limits.card} fotos JPG o PNG · ${MAX_EVIDENCE_MB} MB.`}
          />
        </section>

        <section className="section-card" hidden={mobile && step !== 2}>
          <h2>Transferencias</h2>
          <TransferCapture branch={values.branch} items={transferItems} onChange={setTransferItems} />
        </section>

        <section className="section-card" hidden={mobile && step !== 3}>
          <h2>Tirilla de cierre POS</h2>
          <p className="lead">Sube la foto de la tirilla de Restaurant Pe o de la aplicación POS.</p>
          <EvidenceUploader
            label="Tirilla de cierre"
            required
            dropzone
            branch={values.branch}
            capture
            accept="image/png,image/jpeg"
            value={posEvidence}
            onChange={setPosEvidence}
            help={`Una foto. JPG o PNG · ${MAX_EVIDENCE_MB} MB.`}
          />
        </section>

        <section className="section-card" hidden={mobile && step !== 4}>
          <h2>Gastos</h2>
          <p className="lead">{role === 'superadmin'
            ? 'Puedes marcar gastos de esta sede y esta fecha, también si los registró otro cajero.'
            : 'Revisa los gastos creados. Solo se adjuntan los de esta sede, esta fecha y este cajero.'}</p>
          {expenseBlock}
        </section>

        <section className="section-card stack" hidden={mobile && step !== 5}>
          <h2>Devoluciones</h2>
          <p className="lead">Registra las devoluciones del turno. Son informativas: no cambian tu cuadre. Tesorería decide después si alguna afecta la venta.</p>
          {devoluciones.length === 0 ? (
            <p className="help">No hay devoluciones. Si hubo alguna, agrégala.</p>
          ) : (
            <div className="stack">
              {devoluciones.map((d) => (
                <div key={d.id} className="form-grid" style={{ alignItems: 'end' }}>
                  <CurrencyInput
                    label="Monto (COP)"
                    value={d.amount}
                    onChange={(event) => setDevoluciones((prev) => prev.map((x) => (x.id === d.id ? { ...x, amount: event.target.value } : x)))}
                  />
                  <label className="field">
                    Motivo
                    <input
                      value={d.reason}
                      maxLength={300}
                      placeholder="Ej: plato devuelto, cobro doble…"
                      onChange={(event) => setDevoluciones((prev) => prev.map((x) => (x.id === d.id ? { ...x, reason: event.target.value } : x)))}
                    />
                  </label>
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={() => setDevoluciones((prev) => prev.filter((x) => x.id !== d.id))}
                  >Quitar</button>
                </div>
              ))}
            </div>
          )}
          <div className="actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setDevoluciones((prev) => [...prev, { id: crypto.randomUUID(), amount: '', reason: '' }])}
            >Agregar devolución</button>
          </div>
        </section>

        <section className="section-card" hidden={mobile && step !== 6}>
          <h2>{mobile ? 'Así va el cuadre' : 'Resumen y evidencias'}</h2>
          <MoneyMethodCards
            cash={centsFromCOP(cashCOP)}
            card={centsFromCOP(cardCOP)}
            transfer={centsFromCOP(transferCOP)}
            expenses={expensesCents}
            declared={declaredCents}
          />
          <p className="help">{values.date} · {values.shift} · {matched.length} gasto{matched.length === 1 ? '' : 's'} · {evidence.length} foto{evidence.length === 1 ? '' : 's'} de datáfono</p>
          <label className="field">
            Notas
            <textarea maxLength={1000} {...register('notes')} />
          </label>
          {limits.notes > 0 ? (
          <EvidenceUploader
            label="Soportes de notas"
            dropzone
            branch={values.branch}
            capture
            multiple
            maxFiles={limits.notes}
            value={notesEvidence}
            onChange={setNotesEvidence}
            help={`Opcional. Hasta ${limits.notes} soportes · ${MAX_EVIDENCE_MB} MB. Cámara, galería o PDF. No suman a transferencias.`}
          />
          ) : null}
          <p className="help">Después de enviar no podrás modificar el cuadre ni eliminar sus fotos.</p>
        </section>

        {duplicate && mobile && step === lastStep ? (
          <div className="error">{values.shift === ALL_DAY_SHIFT ? 'Ya tienes un cuadre ese día.' : 'Ya tienes un cuadre creado para esta sede, fecha y jornada.'}</div>
        ) : null}
        {error ? <div className="error">{error}</div> : null}

        {mobile ? (
          <div className="wizard-nav">
            {step > 0 ? <button type="button" className="btn btn-secondary" onClick={() => goTo(step - 1)}>Atrás</button> : (
              <button type="button" className="btn btn-secondary" onClick={leaveToList}>Cancelar</button>
            )}
            {step < lastStep ? (
              <button type="button" className="btn btn-primary" onClick={goNext} disabled={step === 0 && duplicate}>Siguiente</button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={requestSend} disabled={isPending || duplicate}>Enviar cuadre</button>
            )}
          </div>
        ) : (
          <div className="actions">
            <button type="button" className="btn btn-secondary" onClick={leaveToList}>Cancelar</button>
            <button type="button" className="btn btn-primary" onClick={requestSend} disabled={isPending || duplicate}>Enviar cuadre</button>
          </div>
        )}
      </form>

      <Modal open={expenseOpen} title="Registrar gasto" onClose={() => setExpenseOpen(false)}>
        <ExpenseForm
          embedded
          defaults={{
            branch: values.branch,
            date: canPickDate ? values.date : businessDayBogota(),
            shift: (EXPENSE_SHIFTS.includes(values.shift as ExpenseShift) ? values.shift : 'Mañana') as ExpenseShift,
          }}
          onSaved={() => setExpenseOpen(false)}
          onCancel={() => setExpenseOpen(false)}
        />
      </Modal>

      {sentId ? (
        <div className="modal-backdrop" role="presentation">
          <div className="modal sent-dialog" role="dialog" aria-modal="true" aria-labelledby="sent-title">
            <span className="sent-dialog-mark" aria-hidden="true">
              <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2.2">
                <path d="M5.5 12.5 10 17l8.5-9.5" />
              </svg>
            </span>
            <h2 id="sent-title">Cuadre enviado</h2>
            <p>Tu cuadre quedó en revisión del administrador.</p>
            <button type="button" className="btn btn-primary" onClick={() => navigate(`/app/cuadres/${sentId}`)}>Ver cuadre</button>
            <button type="button" className="btn btn-secondary" onClick={() => navigate('/app/cuadres')}>Listo</button>
          </div>
        </div>
      ) : null}
      <ConfirmDialog
        open={confirmOpen}
        title="Enviar cuadre"
        message={firstArqueo || closeDay
          ? '¿Enviar el cierre de caja? El día queda cerrado: no podrás agregar otro arqueo ni modificar este.'
          : '¿Enviar este cuadre? Quedará bloqueado y no podrás modificarlo ni eliminar sus fotos.'}
        confirmLabel="Sí, enviar"
        busy={isPending}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => {
          void handleSubmit(handleConfirmSubmit, (fieldErrors) => {
            const message = fieldErrors.branch
              ? 'Selecciona la sede antes de enviar.'
              : fieldErrors.date
                ? 'Indica la fecha del cuadre.'
                : 'Revisa los datos del cuadre.';
            setError(message);
            setConfirmOpen(false);
            if (mobile) setStep(0);
          })();
        }}
      />
      <ConfirmDialog
        open={Boolean(expenseToDelete)}
        title="Eliminar gasto"
        message="Se borra este gasto. Todavía no está en un cuadre."
        confirmLabel="Eliminar"
        danger
        busy={removeExpense.isPending}
        onClose={() => { if (!removeExpense.isPending) setExpenseToDelete(null); }}
        onConfirm={() => { if (expenseToDelete) removeExpense.mutate(expenseToDelete); }}
      />
      <ConfirmDialog
        open={cancelOpen}
        title="Cancelar este cuadre"
        message="¿Cancelar este cuadre? Se eliminarán los datos y fotografías guardados en el borrador."
        confirmLabel="Cancelar y eliminar borrador"
        cancelLabel="Volver a cuadres"
        danger
        busy={cancelBusy}
        onClose={() => { if (!cancelBusy) leaveToList(); }}
        onConfirm={() => void confirmDiscard()}
      />
    </>
  );
}
