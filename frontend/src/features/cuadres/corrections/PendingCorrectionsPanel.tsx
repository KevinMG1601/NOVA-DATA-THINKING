import { Link } from 'react-router-dom';
import type { Role } from '@/types';
import { StatusBadge } from '@/components/StatusBadge';
import { correctionCardLines, correctionLead, type PendingCorrectionItem } from './pendingCorrections';

export function PendingCorrectionsPanel({
  role,
  items,
  branchName,
}: {
  role: Role | null | undefined;
  items: PendingCorrectionItem[];
  branchName: (id: string) => string;
}) {
  if (!items.length) return null;
  const lines = correctionCardLines(items, branchName);
  return (
    <section className="panel pending-corrections">
      <div className="panel-head">
        <div>
          <h2>Correcciones</h2>
          <p className="chart-hint">{correctionLead(role, items.length)}</p>
        </div>
        <span className="pill pending">{items.length} pendiente{items.length === 1 ? '' : 's'}</span>
      </div>
      <div className="stack">
        {lines.map((line) => (
          <Link key={line.id} className="pending-correction" to={line.to}>
            <span>
              <strong>{line.title}</strong>
              <small>{line.detail}</small>
            </span>
            <StatusBadge status={line.status} iconOnly />
          </Link>
        ))}
      </div>
    </section>
  );
}
