import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { queryKeys } from '@/app/queryClient';
import { lowReportService } from '@/services/lowReportService';
import { catalogService } from '@/services/userService';
import { formatCOP } from '@/utils/money';
import { nameOf } from '@/utils/names';
import { can, LOSS_ROLES } from '@/utils/roles';
import { useAuth } from '@/context/AuthContext';
import { LoadingScreen } from '@/components/LoadingScreen';
import { ErrorState } from '@/components/ErrorState';
import { StatusBadge } from '@/components/StatusBadge';
import { RoleGuard } from '@/components/RoleGuard';
import { EvidenceGallery } from '@/components/EvidenceGallery';
import { LossEvidence } from '@/features/bajas/evidencias/LossEvidence';
import { ReviewForm } from '@/features/bajas/revision/ReviewForm';
import { AuthorizeForm } from '@/features/bajas/autorizacion/AuthorizeForm';

export function LowDetailPage() {
  return (
    <RoleGuard roles={LOSS_ROLES}>
      <LowDetail />
    </RoleGuard>
  );
}

function LowDetail() {
  const { id = '' } = useParams();
  const { role, branches } = useAuth();
  const reportQuery = useQuery({ queryKey: queryKeys.lossDetail(id), queryFn: () => lowReportService.get(id), enabled: Boolean(id) });
  const employeesQuery = useQuery({ queryKey: queryKeys.employees, queryFn: catalogService.employees });
  if (reportQuery.isLoading) return <LoadingScreen message="Cargando baja…" />;
  if (reportQuery.isError || !reportQuery.data) {
    return <ErrorState message={reportQuery.error?.message || 'Baja no encontrada.'} actionLabel="Reintentar" onAction={() => void reportQuery.refetch()} />;
  }
  const report = reportQuery.data;
  const employees = employeesQuery.data || [];
  const showReview = report.status === 'Pendiente' && can(role ?? undefined, 'ingeniera');
  const showAuthorize = report.payroll_status === 'Pendiente de autorización' && can(role ?? undefined, 'ingeniera');

  return (
    <div className="stack">
      <div className="heading">
        <div>
          <h1>{report.product_name}</h1>
          <p>{nameOf(branches, report.branch)} · {report.date}</p>
        </div>
        <StatusBadge status={report.status} />
      </div>
      <section className="section-card">
        <div className="note">
          {report.quantity} {report.unit} × {formatCOP(report.price_cents)} = <b>{formatCOP(report.total_cents)}</b>
        </div>
        <div className="note">{report.reason}</div>
        <LossEvidence id={report.evidence} at={report.created_at} />
        <div className="detail-grid">
          <div><small>Revisión</small><StatusBadge status={report.status} /></div>
          <div><small>Nómina</small><StatusBadge status={report.payroll_status} /></div>
        </div>
        {!showReview ? (
          <div className="note">
            Responsables: {report.responsibles.map((id) => nameOf(employees, id)).join(', ')}
            {report.allocations?.map((item) => (
              <p key={item.employee}>{nameOf(employees, item.employee)}: {formatCOP(item.cents)}</p>
            ))}
          </div>
        ) : null}
        {report.review_notes ? <div className="note">{report.review_notes}</div> : null}
        {report.authorization_reference ? (
          <div className="note">
            Autorización: {report.authorization_reference}
            {report.authorization_evidence ? (
              <EvidenceGallery items={[{ id: report.authorization_evidence, label: 'Soporte de autorización', at: report.authorized_at ?? undefined }]} />
            ) : null}
          </div>
        ) : null}
      </section>
      {showReview ? <ReviewForm report={report} employees={employees} /> : null}
      {showAuthorize ? <AuthorizeForm report={report} /> : null}
    </div>
  );
}
