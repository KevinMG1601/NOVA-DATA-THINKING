import { useId, useMemo, useState } from 'react';
import type { NamedItem } from '@/types';

interface SearchSelectProps {
  label: string;
  items: NamedItem[];
  value: string;
  onChange: (value: string) => void;
  emptyLabel?: string;
  required?: boolean;
  name?: string;
}

export function SearchSelect({ label, items, value, onChange, emptyLabel, required, name }: SearchSelectProps) {
  const labelId = useId();
  const searchId = useId();
  const selectId = useId();
  const [query, setQuery] = useState('');
  const filtered = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return items.filter((item) => item.name.toLocaleLowerCase().includes(needle) || item.id.toLocaleLowerCase().includes(needle));
  }, [items, query]);

  return (
    <div className="field">
      <span id={labelId}>{label}</span>
      <label className="sr-only" htmlFor={searchId}>{label} — buscar</label>
      <input id={searchId} type="search" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar…" aria-labelledby={labelId} />
      <label className="sr-only" htmlFor={selectId}>{label} — lista</label>
      <select id={selectId} name={name} value={value} required={required} onChange={(event) => onChange(event.target.value)} aria-labelledby={labelId}>
        {emptyLabel ? <option value="">{emptyLabel}</option> : null}
        {filtered.map((item) => (
          <option key={item.id} value={item.id}>{item.name}</option>
        ))}
      </select>
    </div>
  );
}
