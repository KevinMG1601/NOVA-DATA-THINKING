import {
  CASH_CANCELLED,
  CASH_CONFIRMED,
  CASH_DRAFT,
  type CashClosing,
} from '@/types';
import { inAdminQueue, inCashierCorrection, inTreasuryQueue } from '@/utils/cashStatus';
import { isCorrectionResolved } from '@/utils/correctionFields';
import { formatDateTime } from '@/utils/dates';
import { differenceTone } from '@/utils/difference';
import { formatCOP } from '@/utils/money';

type StepState = 'done' | 'now' | 'wait';

function factDate(iso: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return iso;
  return new Intl.DateTimeFormat('es-CO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`));
}

function whenOf(iso?: string | null) {
  if (!iso) return '';
  return formatDateTime(iso);
}

function gapParts(cents: number | null): { word: string; amount: string; tone: string } {
  if (cents == null) return { word: 'Pendiente', amount: '', tone: '' };
  if (cents < 0) return { word: 'Faltante', amount: formatCOP(-cents), tone: differenceTone(cents) };
  if (cents > 0) return { word: 'Sobrante', amount: formatCOP(cents), tone: differenceTone(cents) };
  return { word: 'Exacto', amount: formatCOP(0), tone: differenceTone(cents) };
}

export function CashFlowStatus({
  cash,
  cashierName,
  reviewerName,
  confirmerName,
  branchName,
  arqueo,
  pieces,
  generalDifference,
}: {
  cash: CashClosing;
  cashierName: string;
  reviewerName: string;
  confirmerName: string;
  branchName: string;
  arqueo?: { label: string; hours: string; status: string; createdAt: string; sales: number | null } | null;
  pieces?: Array<{ label: string; cashier: string; difference: number | null; reviewer: string }>;
  generalDifference?: number | null;
}) {
  const sourceStatus = arqueo?.status || cash.status;
  const cancelled = sourceStatus === CASH_CANCELLED || cash.status === CASH_CANCELLED;
  const confirmed = !arqueo && cash.status === CASH_CONFIRMED;
  const treasuryNow = !cancelled && !arqueo && inTreasuryQueue(cash);
  const arqueoReviewed = Boolean(arqueo && arqueo.sales != null);
  const cashierNow = !arqueo && !cancelled && !confirmed && (sourceStatus === CASH_DRAFT || inCashierCorrection(cash));
  const adminNow = !arqueo && !cancelled && !confirmed && !treasuryNow && !cashierNow && inAdminQueue(cash);
  const sentDone = arqueo ? arqueo.status !== CASH_DRAFT : !cashierNow && cash.status !== CASH_DRAFT;
  const adminDone = arqueo ? arqueoReviewed : confirmed || treasuryNow || Boolean(cash.reviewed_at);
  const named = (value: string) => (value === 'Pendiente' || value === '…' ? '' : value);
  const openCorrections = (cash.corrections || []).filter((row) => !isCorrectionResolved(row.status)).length;
  const corrected = cash.admin_correction_count || 0;
  const corrections = openCorrections > 0
    ? `${openCorrections} ${openCorrections === 1 ? 'abierta' : 'abiertas'}. Los valores originales se conservan.`
    : corrected > 0
      ? 'Cuadre corregido. Los valores originales se conservan.'
      : 'Ninguna abierta. Los valores originales se conservan.';
  const steps: Array<{ title: string; when: string; who: string; state: StepState }> = [
    {
      title: 'Enviado',
      when: sentDone ? whenOf(arqueo?.createdAt || cash.created_at) || 'Enviado' : sourceStatus === CASH_DRAFT ? 'Borrador' : 'En corrección',
      who: named(cashierName) || 'Cajero',
      state: sentDone ? 'done' : cashierNow ? 'now' : 'wait',
    },
    {
      title: 'Revisado',
      when: arqueo
        ? (arqueoReviewed ? 'Venta registrada' : 'Pendiente')
        : adminDone ? whenOf(cash.reviewed_at) || 'Revisado' : adminNow ? 'En revisión' : 'Pendiente',
      who: adminDone || adminNow ? named(reviewerName) || 'Administrador' : 'Pendiente',
      state: adminDone ? 'done' : adminNow ? 'now' : 'wait',
    },
    {
      title: 'Confirmado',
      when: arqueo
        ? (cash.status === CASH_CONFIRMED && arqueoReviewed ? whenOf(cash.confirmed_at) || 'Confirmado' : 'Pendiente')
        : confirmed ? whenOf(cash.confirmed_at) || 'Confirmado' : treasuryNow ? 'En confirmación' : 'Pendiente',
      who: (arqueo ? cash.status === CASH_CONFIRMED && arqueoReviewed : confirmed || treasuryNow) ? named(confirmerName) || 'Tesorería' : 'Pendiente',
      state: arqueo
        ? (cash.status === CASH_CONFIRMED && arqueoReviewed ? 'done' : 'wait')
        : confirmed ? 'done' : treasuryNow ? 'now' : 'wait',
    },
  ];
  const facts = [
    ...(arqueo?.hours ? [{ label: 'Hora cierre', value: arqueo.hours }] : []),
    { label: 'Fecha', value: factDate(cash.date) },
    { label: 'Sede', value: branchName },
    { label: 'Correcciones', value: corrections },
  ];
  const general = gapParts(generalDifference ?? null);

  return (
    <section className="detail-flow-card">
      <p className="block-title">{arqueo ? `Estado del flujo · ${arqueo.label}` : 'Estado del flujo'}</p>
      <ol className="cash-flow">
        {steps.map((step) => (
          <li key={step.title} className={`cash-flow-step cash-flow-step--${step.state}`}>
            <span />
            <div>
              <strong>{step.title}</strong>
              <small>{[step.when, step.who].filter(Boolean).join(' · ')}</small>
            </div>
          </li>
        ))}
      </ol>
      {pieces && pieces.length ? (
        <div className="flow-gaps">
          {pieces.map((piece) => {
            const gap = gapParts(piece.difference);
            return (
              <div key={piece.label} className="flow-piece">
                <div>
                  <strong>{piece.label}</strong>
                  <small>
                    {piece.cashier}
                    {piece.reviewer === 'Pendiente' ? ' · Sin revisión' : ` · Revisó ${piece.reviewer}`}
                  </small>
                </div>
                <p className={`flow-piece-gap ${gap.tone}`}>
                  {gap.amount ? <b>{gap.amount}</b> : null}
                  <small>{gap.word}</small>
                </p>
              </div>
            );
          })}
          <div className="flow-piece flow-piece-total">
            <strong>Descuadre general</strong>
            <p className={`flow-piece-gap ${general.tone}`}>
              {general.amount ? <b>{general.amount}</b> : null}
              <small>{general.word}</small>
            </p>
          </div>
        </div>
      ) : null}
      <dl className="detail-facts">
        {facts.map((fact) => (
          <div key={fact.label}>
            <dt>{fact.label}</dt>
            <dd>{fact.value}</dd>
          </div>
        ))}
        {cash.created_by_admin ? (
          <div>
            <dt>Origen</dt>
            <dd>Creado por administrador</dd>
          </div>
        ) : null}
      </dl>
    </section>
  );
}
