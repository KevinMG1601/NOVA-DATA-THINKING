import { APP_VERSION } from '@/config/version';

interface BrandLockupProps {
  compact?: boolean;
}

export function BrandLockup({ compact = false }: BrandLockupProps) {
  return (
    <div className={`brand-lockup ${compact ? 'compact' : ''}`}>
      <span className="brand-badge">
        <img src="/logo-192.png" alt="" />
      </span>
      {compact ? <span className="sr-only">Carbones</span> : (
        <div>
          <strong>Carbones</strong>
          <small>v{APP_VERSION}</small>
        </div>
      )}
    </div>
  );
}
