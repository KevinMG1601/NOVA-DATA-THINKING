import type { CashDaySegment } from '@/types';
import { pieceLabel } from '@/utils/dayView';

interface ArqueoSelectProps {
  arqueos: CashDaySegment[];
  value: string;
  onChange: (id: string) => void;
  label?: string;
  /** Ids que se pueden elegir; por defecto, todos. */
  only?: string[];
}

/** Elige el arqueo del día al que aplica una corrección. */
export function ArqueoSelect({ arqueos, value, onChange, label = 'Arqueo a corregir', only }: ArqueoSelectProps) {
  const choices = only ? arqueos.filter((row) => only.includes(row.id)) : arqueos;
  if (choices.length < 2) return null;
  return (
    <label className="field">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {choices.map((row) => (
          <option key={row.id} value={row.id}>
            {pieceLabel(arqueos.indexOf(row), arqueos.length)}{row.time_label ? ` · ${row.time_label}` : ''}
          </option>
        ))}
      </select>
    </label>
  );
}
