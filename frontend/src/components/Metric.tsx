import type { ReactNode } from 'react';

export type MetricTone = 'neutral' | 'info' | 'warn' | 'danger' | 'ok';

export function Metric({
  label,
  value,
  hint,
  tone = 'neutral',
  onClick,
}: {
  label: string;
  value: ReactNode;
  hint?: string;
  tone?: MetricTone;
  onClick?: () => void;
}) {
  const className = `metric ${tone}${onClick ? ' metric-button' : ''}`;
  if (onClick) {
    return (
      <button type="button" className={className} onClick={onClick}>
      <div className="metric-top">
        <div className="label">{label}</div>
        <span className="metric-dot" aria-hidden="true" />
      </div>
      <strong>{value}</strong>
      {hint ? <small>{hint}</small> : null}
    </button>
    );
  }
  return (
    <div className={className}>
      <div className="metric-top">
        <div className="label">{label}</div>
        <span className="metric-dot" aria-hidden="true" />
      </div>
      <strong>{value}</strong>
      {hint ? <small>{hint}</small> : null}
    </div>
  );
}
