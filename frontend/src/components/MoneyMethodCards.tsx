import { formatCOP } from '@/utils/money';

interface MoneyMethodCardsProps {
  cash: number;
  card: number;
  transfer: number;
  expenses: number;
  declared: number;
}

const METHODS = [
  { key: 'cash', label: 'Efectivo', hint: 'Billetes y monedas', tone: 'cash' },
  { key: 'card', label: 'Datáfono', hint: 'Cierres de tarjeta', tone: 'card' },
  { key: 'transfer', label: 'Transferencias', hint: 'Comprobantes', tone: 'transfer' },
  { key: 'expenses', label: 'Gastos', hint: 'Salidas de caja', tone: 'expenses' },
] as const;

export function MoneyMethodCards({ cash, card, transfer, expenses, declared }: MoneyMethodCardsProps) {
  const values = { cash, card, transfer, expenses };
  return (
    <div className="method-grid">
      {METHODS.map((method) => (
        <article key={method.key} className={`method-card ${method.tone}`}>
          <small>{method.label}</small>
          <strong>{formatCOP(values[method.key])}</strong>
          <span>{method.hint}</span>
        </article>
      ))}
      <article className="method-card total">
        <div>
          <small>Total reportado</small>
          <span>Suma de todos los medios</span>
        </div>
        <strong>{formatCOP(declared)}</strong>
      </article>
    </div>
  );
}
