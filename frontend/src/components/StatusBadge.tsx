import { CASH_ADMIN_CORRECTION, CASH_CANCELLED, CASH_CASHIER_CORRECTION, CASH_CONFIRMED, CASH_CORRECTIONS_PENDING, CASH_CREATED, CASH_DRAFT, CASH_RESUBMITTED, CASH_REVIEWED } from '@/types';

interface StatusBadgeProps {
  status: string;
  iconOnly?: boolean;
}

type StatusKind = 'created' | 'reviewed' | 'confirmed' | 'correction' | 'pending' | 'draft' | 'ok' | 'danger' | 'neutral';

function kindOf(status: string): StatusKind {
  if (status === CASH_DRAFT) return 'draft';
  if (status === CASH_CREATED) return 'created';
  if (status === CASH_REVIEWED || status === CASH_RESUBMITTED) return 'reviewed';
  if (status === CASH_CASHIER_CORRECTION || status === CASH_ADMIN_CORRECTION || status === CASH_CORRECTIONS_PENDING) return 'correction';
  if (status === CASH_CONFIRMED || /confirmado por tesorer/i.test(status) || status === 'Confirmada en banco') return 'confirmed';
  if (status === CASH_CANCELLED || /Descuadrado|Rechazada/.test(status)) return 'danger';
  if (/correcci/i.test(status) || /Pendiente|aclaración|No encontrada/i.test(status)) return 'pending';
  if (/Aprobada|Autorizada|Asume|Cuadrado|Activo|Adjunto/.test(status)) return 'ok';
  if (/Inactivo|Sin cuadre/.test(status)) return 'pending';
  if (/Creado/.test(status)) return 'created';
  if (/Revisado/.test(status)) return 'reviewed';
  return 'neutral';
}

function labelOf(status: string): string {
  if (status === CASH_DRAFT) return 'Borrador';
  if (status === CASH_CREATED) return 'Creado';
  if (status === CASH_REVIEWED) return 'Revisado';
  if (status === CASH_RESUBMITTED) return 'Reenviado';
  if (status === CASH_CONFIRMED || /confirmado por tesorer/i.test(status)) return 'Confirmado';
  if (status === CASH_CASHIER_CORRECTION || status === CASH_ADMIN_CORRECTION || status === CASH_CORRECTIONS_PENDING) return 'Corrección';
  if (status === CASH_CANCELLED) return 'Cancelado';
  if (status === 'Adjunto al cuadre') return 'Adjunto';
  if (status === 'Sin cuadre asociado') return 'Libre';
  if (status === 'Pendiente de autorización') return 'Pendiente';
  if (status === 'Asume empresa') return 'Asume';
  if (status === 'Autorizada para exportar') return 'Autorizada';
  if (status === 'Confirmada en banco') return 'Confirmada';
  if (/^\d+\s+pendiente/i.test(status)) return 'Pendiente';
  if (/correcci/i.test(status)) return 'Corrección';
  const first = status.trim().split(/\s+/)[0];
  return first || status;
}

function StatusIcon({ kind }: { kind: StatusKind }) {
  const common = {
    className: 'status-badge-icon',
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  };
  if (kind === 'draft') {
    return (
      <svg {...common}>
        <path d="M7 3.8h6.8L18.8 8.6V20.2H7A1.2 1.2 0 0 1 5.8 19V5A1.2 1.2 0 0 1 7 3.8Z" />
        <path d="M13.6 3.9V8.8h4.9" />
      </svg>
    );
  }
  if (kind === 'pending') {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="8.2" />
        <path d="M12 7.2V12l3.2 2" />
      </svg>
    );
  }
  if (kind === 'created') {
    return (
      <svg {...common}>
        <circle cx="12" cy="8" r="3.2" />
        <path d="M5.8 19.2c.8-3.1 3.2-4.8 6.2-4.8s5.4 1.7 6.2 4.8" />
      </svg>
    );
  }
  if (kind === 'correction') {
    return (
      <svg {...common}>
        <path d="M12 20h8" />
        <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5Z" />
      </svg>
    );
  }
  if (kind === 'reviewed') {
    return (
      <svg {...common}>
        <path d="M8 4.5h6.2L18.5 8.8V19a1.5 1.5 0 0 1-1.5 1.5H8A1.5 1.5 0 0 1 6.5 19V6A1.5 1.5 0 0 1 8 4.5Z" />
        <path d="M14.2 4.6V8.8h4.2M9.2 13.2h5.6M9.2 16.4h3.8" />
      </svg>
    );
  }
  if (kind === 'confirmed' || kind === 'ok') {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="8.2" />
        <path d="M8.4 12.2 10.8 14.6 15.7 9.4" />
      </svg>
    );
  }
  if (kind === 'danger') {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="8.2" />
        <path d="M9.2 9.2 14.8 14.8M14.8 9.2 9.2 14.8" />
      </svg>
    );
  }
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M8 12h8" />
    </svg>
  );
}

export function StatusBadge({ status }: StatusBadgeProps) {
  const kind = kindOf(status);
  const label = labelOf(status);
  return (
    <span
      className={`status-badge status-badge--${kind}`}
      title={status}
      aria-label={status}
    >
      <StatusIcon kind={kind} />
      <span className="status-badge-text">{label}</span>
    </span>
  );
}
