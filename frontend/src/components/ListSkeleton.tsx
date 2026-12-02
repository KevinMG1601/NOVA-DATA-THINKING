interface ListSkeletonProps {
  rows?: number;
  label?: string;
}

export function ListSkeleton({ rows = 5, label = 'Cargando…' }: ListSkeletonProps) {
  return (
    <div className="list-skeleton" role="status" aria-busy="true" aria-label={label}>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="skeleton list-skeleton-row" />
      ))}
    </div>
  );
}
