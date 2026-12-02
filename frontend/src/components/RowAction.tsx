export type RowActionKind = 'view' | 'edit';

export function rowActionKind(label: string): RowActionKind {
  return /editar|corregir|continuar|confirmar|revisar|reenviar|autorizar/i.test(label) ? 'edit' : 'view';
}

export function RowAction({
  label,
  kind,
  onClick,
}: {
  label: string;
  kind?: RowActionKind;
  onClick: () => void;
}) {
  const resolved = kind ?? rowActionKind(label);
  return (
    <button type="button" className="row-action" onClick={onClick} aria-label={label} title={label}>
      {resolved === 'edit' ? <EditIcon /> : <ViewIcon />}
    </button>
  );
}

function ViewIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.6 12s3.2-6.2 8.4-6.2S20.4 12 20.4 12s-3.2 6.2-8.4 6.2S3.6 12 3.6 12Z" />
      <circle cx="12" cy="12" r="2.4" />
    </svg>
  );
}

function EditIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 20h8" />
      <path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4 11.5-11.5Z" />
    </svg>
  );
}
