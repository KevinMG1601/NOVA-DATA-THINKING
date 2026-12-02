import { BILL_DENOMS, COIN_DENOMS } from '@/types';
import { formatCOP } from '@/utils/money';
import { DenominationArt } from '@/features/cuadres/creation/DenominationArt';

interface DenominationSummaryProps {
  denominations: Record<string, number> | null | undefined;
}

export function DenominationSummary({ denominations }: DenominationSummaryProps) {
  if (!denominations) return null;
  const bills = BILL_DENOMS.filter((denom) => denominations[String(denom)]);
  const coins = COIN_DENOMS.filter((denom) => denominations[String(denom)]);
  if (!bills.length && !coins.length) return null;

  return (
    <div className="denom-readout">
      <h3>Conteo de efectivo</h3>
      {bills.length ? (
        <DenomGroup title="Billetes" denoms={bills} counts={denominations} />
      ) : null}
      {coins.length ? (
        <DenomGroup title="Monedas" denoms={coins} counts={denominations} />
      ) : null}
    </div>
  );
}

function DenomGroup({
  title,
  denoms,
  counts,
}: {
  title: string;
  denoms: number[];
  counts: Record<string, number>;
}) {
  return (
    <div className="denom-readout-group">
      <p className="block-title">{title}</p>
      <div className="denom-readout-list">
        {denoms.map((denom) => (
          <DenomRow key={denom} denom={denom} count={counts[String(denom)] || 0} />
        ))}
      </div>
    </div>
  );
}

function DenomRow({ denom, count }: { denom: number; count: number }) {
  return (
    <div className="denom-readout-row">
      <DenominationArt value={denom} compact />
      <div className="denom-readout-meta">
        <b>{formatCOP(denom * 100)}</b>
        <small>{count} {denom >= 2000 ? (count === 1 ? 'billete' : 'billetes') : (count === 1 ? 'moneda' : 'monedas')}</small>
      </div>
      <strong className="denom-readout-sum">{formatCOP(denom * count * 100)}</strong>
    </div>
  );
}
