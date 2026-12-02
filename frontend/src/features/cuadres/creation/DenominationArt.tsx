const BILLS: Record<number, { from: string; to: string; ink: string }> = {
  100000: { from: '#3db8d8', to: '#1a7fa3', ink: '#08394a' },
  50000: { from: '#8d6bc9', to: '#5b3d96', ink: '#2a1650' },
  20000: { from: '#f0a04b', to: '#d06a1a', ink: '#5a2c08' },
  10000: { from: '#d86a5a', to: '#a3382c', ink: '#4a120c' },
  5000: { from: '#c4a06a', to: '#8a6a3a', ink: '#3d2a12' },
  2000: { from: '#5b8fd4', to: '#2f5ea8', ink: '#102448' },
};

const COINS: Record<number, { outer: string; inner: string; rim: string }> = {
  1000: { outer: '#d7b15a', inner: '#ece6d6', rim: '#8c6d2c' },
  500: { outer: '#e0b85a', inner: '#f3d98a', rim: '#9a7347' },
  200: { outer: '#c9a24a', inner: '#e8c56a', rim: '#7d5b22' },
  100: { outer: '#b8b8b8', inner: '#e4e4e4', rim: '#6f6f6f' },
  50: { outer: '#c5c0b4', inner: '#eeeae0', rim: '#7a7468' },
};

function shortLabel(value: number): string {
  if (value >= 1000) return `$${value / 1000} mil`;
  return `$${value}`;
}

export function DenominationArt({ value, compact = false }: { value: number; compact?: boolean }) {
  const bill = BILLS[value];
  if (bill) {
    return (
      <svg className={`denom-art bill${compact ? ' compact' : ''}`} viewBox="0 0 160 88" role="img" aria-label={shortLabel(value)}>
        <defs>
          <linearGradient id={`bill-${value}${compact ? '-c' : ''}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={bill.from} />
            <stop offset="1" stopColor={bill.to} />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="156" height="84" rx="10" fill={`url(#bill-${value}${compact ? '-c' : ''})`} />
        <rect x="8" y="8" width="144" height="72" rx="7" fill="none" stroke="rgba(255,255,255,.45)" strokeWidth="1.5" />
        <circle cx="28" cy="44" r="14" fill="rgba(255,255,255,.18)" />
        <circle cx="132" cy="44" r="10" fill="rgba(255,255,255,.12)" />
        {compact ? null : (
          <>
            <text x="80" y="40" textAnchor="middle" fill="#fff" fontSize="18" fontWeight="700" fontFamily="Roboto, sans-serif">
              {shortLabel(value)}
            </text>
            <text x="80" y="60" textAnchor="middle" fill="rgba(255,255,255,.85)" fontSize="10" letterSpacing="1.4" fontFamily="Roboto, sans-serif">
              COLOMBIA
            </text>
          </>
        )}
      </svg>
    );
  }

  const coin = COINS[value] ?? { outer: '#c5c0b4', inner: '#eeeae0', rim: '#7a7468' };
  return (
    <svg className={`denom-art coin${compact ? ' compact' : ''}`} viewBox="0 0 88 88" role="img" aria-label={shortLabel(value)}>
      <circle cx="44" cy="44" r="40" fill={coin.outer} stroke={coin.rim} strokeWidth="3" />
      <circle cx="44" cy="44" r="28" fill={coin.inner} stroke={coin.rim} strokeWidth="1.5" />
      {compact ? null : (
        <>
          <text x="44" y="40" textAnchor="middle" fill="#1D1B20" fontSize="13" fontWeight="700" fontFamily="Roboto, sans-serif">
            {shortLabel(value)}
          </text>
          <text x="44" y="56" textAnchor="middle" fill="#5a5348" fontSize="8" letterSpacing="1" fontFamily="Roboto, sans-serif">
            COP
          </text>
        </>
      )}
    </svg>
  );
}
