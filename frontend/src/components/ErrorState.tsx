interface ErrorStateProps {
  title?: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function ErrorState({ title = 'No se pudo continuar', message, actionLabel, onAction }: ErrorStateProps) {
  return (
    <div className="error-state">
      <div>
        <h1>{title}</h1>
        <p>{message}</p>
        {actionLabel && onAction ? (
          <p><button className="btn btn-primary" type="button" onClick={onAction}>{actionLabel}</button></p>
        ) : null}
      </div>
    </div>
  );
}
