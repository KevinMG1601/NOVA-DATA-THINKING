import { classifyDifference, differenceLabel } from '@/utils/difference';

interface DifferenceBannerProps {
  cents: number | null | undefined;
  title?: string;
  hint?: string;
}

const HINTS = {
  faltante: 'Hay menos dinero reportado que las ventas.',
  sobrante: 'Hay más dinero reportado que las ventas.',
  exacto: 'El reporte del cajero coincide con las ventas.',
  pendiente: 'Tesorería aún no confirma este resultado.',
} as const;

export function DifferenceBanner({ cents, title, hint }: DifferenceBannerProps) {
  const kind = classifyDifference(cents);
  return (
    <div className={`diff-card ${kind}`}>
      <small>{title || 'Resultado del cuadre'}</small>
      <strong>{differenceLabel(cents)}</strong>
      <span>{hint || HINTS[kind]}</span>
    </div>
  );
}
