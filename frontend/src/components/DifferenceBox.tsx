import { formatCOP } from '@/utils/money';
import { differenceTone } from '@/utils/difference';

interface DifferenceBoxProps {
  cents: number | null | undefined;
}

export function DifferenceBox({ cents }: DifferenceBoxProps) {
  if (cents == null) return <span className="hint">Sin cerrar</span>;
  const tone = differenceTone(cents);
  const sign = cents > 0 ? '+' : cents < 0 ? '−' : '';
  const word = cents < 0 ? 'faltante' : cents > 0 ? 'sobrante' : '';
  return (
    <span className={`diff ${tone}`}>
      <b>{sign}{formatCOP(Math.abs(cents))}</b>
      {word ? <small>{word}</small> : null}
    </span>
  );
}
