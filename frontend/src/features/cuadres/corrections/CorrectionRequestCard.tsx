import { Link } from 'react-router-dom';
import type { CashClosing, CorrectionRequest } from '@/types';
import { nameInitials, nameOf } from '@/utils/names';
import { formatRelative, formatRelativeWithDate } from '@/utils/dates';
import {
  correctionDisplayFields,
  correctionHasEvidenceFields,
  correctionRoleLabel,
  correctionViewStatus,
  currentCorrectionValue,
  fieldLabel,
  formatCorrectionRaw,
  isCorrectionAnswered,
  isCorrectionResolved,
} from '@/utils/correctionFields';

interface CorrectionRequestCardProps {
  cash: CashClosing;
  request: CorrectionRequest;
  users: Array<{ id: string; name: string; role?: string }>;
  showCashLink?: boolean;
  canRemind?: boolean;
  canResolve?: boolean;
  reminding?: boolean;
  resolving?: boolean;
  onRemind?: () => void;
  onResolve?: () => void;
}

function DenomText({ text }: { text: string }) {
  const parts = text.split(' · ');
  return (
    <span className="correction-denom-line">
      {parts.map((part, index) => (
        <span key={`${part}-${index}`}>
          {index > 0 ? <span className="correction-denom-sep"> · </span> : null}
          <span className="correction-denom-item">{part}</span>
        </span>
      ))}
    </span>
  );
}

function personRole(user: { role?: string } | undefined, fallback: string): string {
  return correctionRoleLabel(user?.role || fallback);
}

export function CorrectionRequestCard({
  cash,
  request,
  users,
  showCashLink = false,
  canRemind = false,
  canResolve = false,
  reminding = false,
  resolving = false,
  onRemind,
  onResolve,
}: CorrectionRequestCardProps) {
  const status = correctionViewStatus(request.status);
  const resolved = isCorrectionResolved(request.status);
  const answered = isCorrectionAnswered(request);
  const fields = correctionDisplayFields(request.fields || [], request.previous_values || {});
  const from = nameOf(users, request.requester_id, '');
  const to = nameOf(users, request.assignee_id, '');
  const fromUser = users.find((user) => user.id === request.requester_id);
  const toUser = users.find((user) => user.id === request.assignee_id);
  const waitingLabel = request.assignee_type === 'admin' ? 'administrador' : 'cajero';
  const showEvidence = answered && correctionHasEvidenceFields(request.fields || []);

  return (
    <article className={`correction-card${answered || resolved ? '' : ' correction-card--pending'}${resolved ? ' correction-card--resolved' : ''}`}>
      <header className="correction-card-head">
        <div className="correction-card-pills">
          <span className={`pill${resolved ? ' ok' : ' pending'}`}>
            <span className="correction-card-dot" aria-hidden="true" />
            {status}
          </span>
          {request.reason ? <span className="pill">{request.reason}</span> : null}
        </div>
        <time dateTime={request.created_at}>{formatRelativeWithDate(request.created_at)}</time>
      </header>

      <div className="correction-card-people">
        <div className="correction-card-person">
          <span className="avatar" aria-hidden="true">{nameInitials(from)}</span>
          <div>
            <strong>{from}</strong>
            <small>{personRole(fromUser, request.requester_role || request.origin)}</small>
          </div>
        </div>
        <span className="correction-card-arrow" aria-hidden="true">→</span>
        <div className="correction-card-person">
          <span className="avatar" aria-hidden="true">{nameInitials(to)}</span>
          <div>
            <strong>{to}</strong>
            <small>{personRole(toUser, request.assignee_type)}</small>
          </div>
        </div>
      </div>

      <p className="correction-card-copy">{request.explanation}</p>

      {fields.length ? (
        <div className="correction-card-fields">
          {fields.map((field) => {
            const previous = formatCorrectionRaw(field, request.previous_values?.[field]);
            const next = formatCorrectionRaw(field, currentCorrectionValue(cash, field));
            return (
              <div className={`correction-card-field${field === 'denominations' ? ' correction-card-field--denoms' : ''}`} key={`${request.id}-${field}`}>
                <span>{fieldLabel(field)}</span>
                <b>
                  {field === 'denominations' ? (
                    previous === next ? <DenomText text={previous} /> : (
                      <>
                        <DenomText text={previous} />
                        <DenomText text={`→ ${next}`} />
                      </>
                    )
                  ) : previous === next ? previous : `${previous} → ${next}`}
                </b>
              </div>
            );
          })}
        </div>
      ) : null}

      {request.response_comment ? (
        <aside className="correction-card-reply">
          <header>
            <small>Respuesta del {waitingLabel}</small>
            {request.responded_at ? <time dateTime={request.responded_at}>Respondió {formatRelative(request.responded_at)}</time> : null}
          </header>
          <p>“{request.response_comment}”</p>
        </aside>
      ) : !answered ? (
        <p className="correction-card-wait">Sin respuesta aún · Esperando al {waitingLabel}</p>
      ) : null}

      {resolved ? null : (
        <footer className="correction-card-actions">
          {showCashLink ? <Link className="btn btn-secondary" to={`/app/cuadres/${cash.id}`}>Ver cuadre</Link> : null}
          {showEvidence ? <a className="btn btn-secondary" href="#cuadre-evidencias">Ver evidencia</a> : null}
          {canRemind && !answered ? (
            <button type="button" className="btn btn-primary" disabled={reminding} onClick={onRemind}>Recordar</button>
          ) : null}
          {canResolve && answered ? (
            <button type="button" className="btn btn-primary" disabled={resolving} onClick={onResolve}>Marcar resuelta</button>
          ) : null}
        </footer>
      )}
    </article>
  );
}
