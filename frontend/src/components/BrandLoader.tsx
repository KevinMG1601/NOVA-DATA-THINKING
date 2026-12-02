import { useTheme } from '@/theme/theme';

interface BrandLoaderProps {
  message?: string;
  compact?: boolean;
}

export function BrandLoader({ message = 'Cargando…', compact = false }: BrandLoaderProps) {
  const { theme } = useTheme();
  const dark = theme === 'dark';
  return (
    <div className={`brand-loader ${compact ? 'compact' : ''} ${dark ? 'dark' : 'light'}`} role="status" aria-live="polite">
      <img
        src={dark ? '/loader-oscuro.svg' : '/loader-claro.svg'}
        alt=""
        width={compact ? 72 : 160}
        height={compact ? 95 : 210}
      />
      <span className="sr-only">{message}</span>
    </div>
  );
}
