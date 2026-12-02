import { formatCOP } from '@/utils/money';
import { DifferenceBox } from '@/components/DifferenceBox';

interface FormulaBlockProps {
  declared: number;
  sales: number | null | undefined;
  difference: number | null | undefined;
}

export function FormulaBlock({ declared, sales, difference }: FormulaBlockProps) {
  return (
    <div className="formula-card">
      <div className="formula-row">
        <span>Total reportado</span>
        <b>{formatCOP(declared)}</b>
      </div>
      <div className="formula-row">
        <span>Ventas del administrador</span>
        <b>{formatCOP(sales)}</b>
      </div>
      <div className="formula-row result">
        <span>Diferencia</span>
        <DifferenceBox cents={difference} />
      </div>
    </div>
  );
}
