import { BILL_DENOMS, COIN_DENOMS, DENOMINATIONS } from '@/types';
import { formatCOP } from '@/utils/money';
import { DenominationArt } from '@/features/cuadres/creation/DenominationArt';

interface DenominationCounterProps {
  values: Record<string, number>;
  onChange: (next: Record<string, number>) => void;
}

function countOf(values: Record<string, number>, denom: number): number {
  return values[String(denom)] || 0;
}

export function DenominationCounter({ values, onChange }: DenominationCounterProps) {
  const total = denominationTotalCOP(values);

  function setCount(denom: number, raw: number) {
    const next = Number.isFinite(raw) ? Math.max(0, Math.min(100000, Math.trunc(raw))) : 0;
    onChange({ ...values, [String(denom)]: next });
  }

  return (
    <div className="full denom-wrap">
      <div className="cash-total" aria-live="polite">
        <div>
          <span>Efectivo contado</span>
          <small>Suma de billetes y monedas</small>
        </div>
        <strong>{formatCOP(total * 100)}</strong>
      </div>

      <h3 className="denom-heading">Billetes</h3>
      <div className="denom-grid bills">
        {BILL_DENOMS.map((denom) => (
          <DenomRow
            key={denom}
            denom={denom}
            count={countOf(values, denom)}
            onSet={(value) => setCount(denom, value)}
          />
        ))}
      </div>

      <h3 className="denom-heading">Monedas</h3>
      <div className="denom-grid coins">
        {COIN_DENOMS.map((denom) => (
          <DenomRow
            key={denom}
            kind="coin"
            denom={denom}
            count={countOf(values, denom)}
            onSet={(value) => setCount(denom, value)}
          />
        ))}
      </div>
    </div>
  );
}

function DenomRow({
  denom,
  count,
  onSet,
  kind = 'bill',
}: {
  denom: number;
  count: number;
  onSet: (value: number) => void;
  kind?: 'bill' | 'coin';
}) {
  const line = denom * count;
  return (
    <div className={`denom-card ${kind === 'coin' ? 'coin-card' : ''} ${count > 0 ? 'has-count' : ''}`}>
      <DenominationArt value={denom} compact />
      <div className="denom-meta">
        <b>{formatCOP(denom * 100)}</b>
        <small>
          {count > 0
            ? `${count} ${count === 1 ? 'unidad' : 'unidades'} · ${formatCOP(line * 100)}`
            : 'Sin unidades'}
        </small>
      </div>
      <div className="denom-stepper">
        <button type="button" aria-label={`Quitar ${formatCOP(denom * 100)}`} onClick={() => onSet(count - 1)} disabled={count <= 0}>−</button>
        <input
          type="text"
          inputMode="numeric"
          aria-label={`Cantidad de ${formatCOP(denom * 100)}`}
          value={count}
          onChange={(event) => onSet(Number(event.target.value.replace(/\D/g, '') || 0))}
        />
        <button type="button" aria-label={`Agregar ${formatCOP(denom * 100)}`} onClick={() => onSet(count + 1)}>+</button>
      </div>
    </div>
  );
}

export function denominationTotalCOP(values: Record<string, number>): number {
  return DENOMINATIONS.reduce((sum, denom) => sum + denom * (values[String(denom)] || 0), 0);
}
