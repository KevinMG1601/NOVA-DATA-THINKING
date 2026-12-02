import { useId } from 'react';
import type { NamedItem } from '@/types';

interface MultiSelectProps {
  label: string;
  items: NamedItem[];
  values: string[];
  onChange: (values: string[]) => void;
}

export function MultiSelect({ label, items, values, onChange }: MultiSelectProps) {
  const labelId = useId();
  function toggle(id: string) {
    onChange(values.includes(id) ? values.filter((item) => item !== id) : [...values, id]);
  }

  return (
    <div className="field branch-picker">
      <div className="branch-picker-head">
        <span id={labelId}>{label}</span>
        {items.length > 1 ? (
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => onChange(values.length === items.length ? [] : items.map((item) => item.id))}
          >
            {values.length === items.length ? 'Quitar todas' : 'Elegir todas'}
          </button>
        ) : null}
      </div>
      <div className="branch-picker-grid" role="group" aria-labelledby={labelId}>
        {items.map((item) => {
          const checked = values.includes(item.id);
          return (
            <button
              type="button"
              key={item.id}
              className={`branch-choice${checked ? ' selected' : ''}`}
              aria-pressed={checked}
              onClick={() => toggle(item.id)}
            >
              <span className="branch-choice-mark" aria-hidden="true">{checked ? '✓' : ''}</span>
              <span className="branch-choice-copy">
                <b>{item.name}</b>
                <small>{checked ? 'Asignada' : 'Toca para asignar'}</small>
              </span>
            </button>
          );
        })}
      </div>
      <small>
        {values.length === 0
          ? 'Selecciona al menos una sede.'
          : values.length === 1
            ? '1 sede seleccionada'
            : `${values.length} sedes seleccionadas`}
      </small>
    </div>
  );
}
